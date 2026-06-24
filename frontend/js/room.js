class WebRTCManager {
    static socket = null;
    static peers = {}; // socketId -> RTCPeerConnection
    static localStream = null;
    static screenStream = null;
    static isAudioMuted = false;
    static isVideoMuted = false;
    static roomId = null;
    static currentUser = null;

    static configuration = {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
        ]
    };

    static async init() {
        AuthManager.requireAuth();
        this.currentUser = ApiService.currentUser;
        
        const params = new URLSearchParams(window.location.search);
        this.roomId = params.get('code') || sessionStorage.getItem('current_room_code');

        if (!this.roomId) {
            document.body.innerHTML = `<div style="padding: 2rem; color: black; background: white;"><h1>Error: Missing Room ID in URL</h1><p>The URL must contain ?code=YOUR_CODE</p><p><strong>Current URL:</strong> ${window.location.href}</p><p><strong>Search Query:</strong> ${window.location.search}</p></div>`;
            return;
        }

        // Fix the URL if the static file server stripped it
        if (!params.get('code')) {
            window.history.replaceState({}, '', `room.html?code=${this.roomId}`);
        }

        document.getElementById('room-code-display').textContent = `Room: ${this.roomId}`;

        try {
            const room = await ApiService.request('/rooms/join', {
                method: 'POST',
                body: { code: this.roomId }
            });
            if (room.host === this.currentUser._id || (room.host && room.host._id === this.currentUser._id)) {
                document.getElementById('btn-end-meeting').style.display = 'flex';
            }
        } catch (error) {
            console.error('Failed to verify room', error);
        }

        try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error('Your browser blocks camera access on unsecured connections. Please use http://localhost:5500 instead of your IP address, or use HTTPS.');
            }
            this.localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            this.addVideoStream('local', this.localStream, `${this.currentUser.name} (You)`);
        } catch (error) {
            console.error('Media access denied or unavailable', error);
            alert(`Camera Error: ${error.message || 'Access denied or no camera found.'}`);
            
            // Create a blank dummy stream so WebRTC doesn't crash completely
            this.localStream = new MediaStream();
            
            // Still render the video container so the user doesn't see a totally blank screen
            this.addVideoStream('local', this.localStream, `${this.currentUser.name} (No Camera)`);
        }

        this.connectSocket();
    }

    static connectSocket() {
        this.socket = io('http://localhost:5001');

        this.socket.on('connect', () => {
            this.socket.emit('join-room', this.roomId, this.currentUser);
        });

        this.socket.on('user-connected', async (user, socketId) => {
            showToast(`${user.name} joined the room`);
            const peerConnection = this.createPeerConnection(socketId, user.name);
            
            const offer = await peerConnection.createOffer();
            await peerConnection.setLocalDescription(offer);

            this.socket.emit('offer', {
                target: socketId,
                caller: this.socket.id,
                sdp: offer,
                user: this.currentUser
            });
        });

        this.socket.on('offer', async (payload) => {
            const peerConnection = this.createPeerConnection(payload.caller, payload.user.name);
            await peerConnection.setRemoteDescription(new RTCSessionDescription(payload.sdp));

            const answer = await peerConnection.createAnswer();
            await peerConnection.setLocalDescription(answer);

            this.socket.emit('answer', {
                target: payload.caller,
                caller: this.socket.id,
                sdp: answer
            });
        });

        this.socket.on('answer', async (payload) => {
            const peerConnection = this.peers[payload.caller];
            if (peerConnection) {
                await peerConnection.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            }
        });

        this.socket.on('ice-candidate', async (payload) => {
            const peerConnection = this.peers[payload.caller];
            if (peerConnection) {
                try {
                    await peerConnection.addIceCandidate(new RTCIceCandidate(payload.candidate));
                } catch (e) {
                    console.error('Error adding received ice candidate', e);
                }
            }
        });

        this.socket.on('user-disconnected', (user, socketId) => {
            showToast(`${user.name} left the room`);
            if (this.peers[socketId]) {
                this.peers[socketId].close();
                delete this.peers[socketId];
            }
            const videoEl = document.getElementById(`video-container-${socketId}`);
            if (videoEl) videoEl.remove();
        });

        // Meeting Ended
        this.socket.on('meeting-ended', () => {
            alert('The host has ended this meeting.');
            window.location.href = 'dashboard.html';
        });

        // Setup Chat, Whiteboard, Files Listeners
        Chat.init(this.socket, this.currentUser);
        Whiteboard.init(this.socket);
        FileManager.init(this.roomId, this.socket);
    }

    static async endMeeting() {
        if (!confirm('Are you sure you want to end this meeting for everyone? This action cannot be undone.')) return;
        try {
            await ApiService.request(`/rooms/${this.roomId}`, { method: 'DELETE' });
            this.socket.emit('end-meeting');
            window.location.href = 'dashboard.html';
        } catch (error) {
            alert(error.message);
        }
    }

    static createPeerConnection(socketId, userName) {
        const peerConnection = new RTCPeerConnection(this.configuration);
        this.peers[socketId] = peerConnection;

        this.localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, this.localStream);
        });

        peerConnection.onicecandidate = event => {
            if (event.candidate) {
                this.socket.emit('ice-candidate', {
                    target: socketId,
                    caller: this.socket.id,
                    candidate: event.candidate
                });
            }
        };

        peerConnection.ontrack = event => {
            const stream = event.streams[0];
            this.addVideoStream(socketId, stream, userName);
        };

        return peerConnection;
    }

    static addVideoStream(id, stream, labelText) {
        let container = document.getElementById(`video-container-${id}`);
        if (!container) {
            container = document.createElement('div');
            container.id = `video-container-${id}`;
            container.className = 'video-container';
            
            const video = document.createElement('video');
            video.autoplay = true;
            video.playsInline = true;
            if (id === 'local') video.muted = true;
            
            const label = document.createElement('div');
            label.className = 'video-label';
            label.textContent = labelText;

            container.appendChild(video);
            container.appendChild(label);
            document.getElementById('video-grid').appendChild(container);
        }

        const videoEl = container.querySelector('video');
        videoEl.srcObject = stream;
    }

    static toggleAudio() {
        this.isAudioMuted = !this.isAudioMuted;
        this.localStream.getAudioTracks()[0].enabled = !this.isAudioMuted;
        
        const btn = document.getElementById('btn-mic');
        btn.innerHTML = this.isAudioMuted ? '<i class="fas fa-microphone-slash"></i>' : '<i class="fas fa-microphone"></i>';
        if (this.isAudioMuted) btn.classList.add('danger'); else btn.classList.remove('danger');
    }

    static toggleVideo() {
        this.isVideoMuted = !this.isVideoMuted;
        this.localStream.getVideoTracks()[0].enabled = !this.isVideoMuted;
        
        const btn = document.getElementById('btn-cam');
        btn.innerHTML = this.isVideoMuted ? '<i class="fas fa-video-slash"></i>' : '<i class="fas fa-video"></i>';
        if (this.isVideoMuted) btn.classList.add('danger'); else btn.classList.remove('danger');
    }

    static async toggleScreenShare() {
        const btn = document.getElementById('btn-screen');
        if (this.screenStream) {
            // Stop sharing
            this.screenStream.getTracks().forEach(track => track.stop());
            this.screenStream = null;
            
            const videoTrack = this.localStream.getVideoTracks()[0];
            for (let socketId in this.peers) {
                const sender = this.peers[socketId].getSenders().find(s => s.track.kind === 'video');
                sender.replaceTrack(videoTrack);
            }
            this.addVideoStream('local', this.localStream, `${this.currentUser.name} (You)`);
            btn.classList.remove('active');
        } else {
            // Start sharing
            try {
                this.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
                const screenTrack = this.screenStream.getVideoTracks()[0];
                
                screenTrack.onended = () => { this.toggleScreenShare(); };

                for (let socketId in this.peers) {
                    const sender = this.peers[socketId].getSenders().find(s => s.track.kind === 'video');
                    sender.replaceTrack(screenTrack);
                }
                this.addVideoStream('local', this.screenStream, `${this.currentUser.name} (Screen)`);
                btn.classList.add('active');
            } catch (error) {
                console.error("Screen share failed", error);
            }
        }
    }
}

class Chat {
    static init(socket, user) {
        this.socket = socket;
        this.user = user;

        const form = document.getElementById('chat-form');
        const input = document.getElementById('chat-input');
        const messagesDiv = document.getElementById('chat-messages');

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const text = input.value.trim();
            if (!text) return;

            const msgData = {
                user: this.user.name,
                text,
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            };

            this.socket.emit('send-message', msgData);
            input.value = '';
        });

        this.socket.on('receive-message', (data) => {
            const div = document.createElement('div');
            div.className = 'message';
            div.innerHTML = `
                <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
                    <span style="font-weight: 600; color: var(--primary);">${data.user}</span>
                    <span style="font-size: 0.8rem; color: var(--text-muted);">${data.time}</span>
                </div>
                <div>${AppLogic.escapeHTML(data.text)}</div>
            `;
            messagesDiv.appendChild(div);
            messagesDiv.scrollTop = messagesDiv.scrollHeight;
        });
    }
}

class Whiteboard {
    static canvas;
    static ctx;
    static isDrawing = false;
    static socket;

    static init(socket) {
        this.socket = socket;
        this.canvas = document.getElementById('whiteboard-canvas');
        this.ctx = this.canvas.getContext('2d');
        
        window.addEventListener('resize', () => this.resizeCanvas());
        this.resizeCanvas();

        const getPos = (e) => {
            const rect = this.canvas.getBoundingClientRect();
            if(e.touches) {
                return { x: e.touches[0].clientX - rect.left, y: e.touches[0].clientY - rect.top };
            }
            return { x: e.clientX - rect.left, y: e.clientY - rect.top };
        };

        const startDrawing = (e) => {
            this.isDrawing = true;
            const pos = getPos(e);
            this.ctx.beginPath();
            this.ctx.moveTo(pos.x, pos.y);
        };

        const draw = (e) => {
            if (!this.isDrawing) return;
            e.preventDefault();
            const pos = getPos(e);
            const color = document.getElementById('color-picker').value;
            const size = document.getElementById('size-picker').value;

            this.ctx.lineTo(pos.x, pos.y);
            this.ctx.strokeStyle = color;
            this.ctx.lineWidth = size;
            this.ctx.lineCap = 'round';
            this.ctx.stroke();

            // Emit draw event
            this.socket.emit('draw', {
                x: pos.x, y: pos.y, color, size, isNewPath: false
            });
        };

        const stopDrawing = () => {
            this.isDrawing = false;
            this.socket.emit('draw', { isNewPath: true });
        };

        this.canvas.addEventListener('mousedown', startDrawing);
        this.canvas.addEventListener('mousemove', draw);
        this.canvas.addEventListener('mouseup', stopDrawing);
        this.canvas.addEventListener('mouseout', stopDrawing);

        // Touch support
        this.canvas.addEventListener('touchstart', startDrawing);
        this.canvas.addEventListener('touchmove', draw);
        this.canvas.addEventListener('touchend', stopDrawing);

        // Receive draw events
        this.socket.on('draw', (data) => {
            if (data.clear) {
                this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
                return;
            }
            if (data.isNewPath) {
                this.ctx.beginPath();
                return;
            }
            this.ctx.lineTo(data.x, data.y);
            this.ctx.strokeStyle = data.color;
            this.ctx.lineWidth = data.size;
            this.ctx.lineCap = 'round';
            this.ctx.stroke();
        });
    }

    static resizeCanvas() {
        const parent = this.canvas.parentElement;
        if (parent) {
            this.canvas.width = parent.clientWidth;
            this.canvas.height = parent.clientHeight;
        }
    }

    static clear() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.socket.emit('draw', { clear: true });
    }
}

class FileManager {
    static roomId = null;
    static socket = null;

    static async init(roomId, socket) {
        this.roomId = roomId;
        this.socket = socket;

        const form = document.getElementById('upload-form');
        const input = document.getElementById('file-input');

        this.loadFiles();

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const file = input.files[0];
            if (!file) return;

            const btn = form.querySelector('button');
            try {
                btn.disabled = true;
                btn.innerHTML = 'Uploading...';

                const formData = new FormData();
                formData.append('file', file);
                formData.append('roomCode', this.roomId);

                const data = await ApiService.request('/files/upload', {
                    method: 'POST',
                    body: formData
                });

                this.socket.emit('send-message', {
                    user: 'System',
                    text: `${ApiService.currentUser.name} shared a file: ${data.fileName}`,
                    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                });

                this.socket.emit('file-uploaded', this.roomId);
                this.renderFile(data);
                input.value = '';
                showToast('File shared successfully!');
            } catch (error) {
                showToast(error.message, 'error');
            } finally {
                btn.disabled = false;
                btn.innerHTML = 'Upload File';
            }
        });

        this.socket.on('file-uploaded', () => {
            this.loadFiles();
        });
    }

    static async loadFiles() {
        try {
            const files = await ApiService.request(`/files/${this.roomId}`);
            const container = document.getElementById('file-list');
            container.innerHTML = '';
            files.forEach(f => this.renderFile(f, container));
        } catch (error) {
            console.error('Failed to load files', error);
        }
    }

    static renderFile(file, container = document.getElementById('file-list')) {
        const div = document.createElement('div');
        div.className = 'message';
        div.style.display = 'flex';
        div.style.justifyContent = 'space-between';
        div.style.alignItems = 'center';
        
        const sizeMB = (file.fileSize / (1024 * 1024)).toFixed(2);
        
        div.innerHTML = `
            <div style="overflow: hidden;">
                <div style="font-weight: 600; font-size: 0.9rem; text-overflow: ellipsis; white-space: nowrap; overflow: hidden;">${AppLogic.escapeHTML(file.fileName)}</div>
                <div style="font-size: 0.8rem; color: var(--text-muted);">${file.uploadedBy.name} • ${sizeMB} MB</div>
            </div>
            <a href="http://localhost:5001${file.fileUrl}" target="_blank" download class="btn btn-primary" style="padding: 0.4rem 0.8rem; font-size: 0.8rem;"><i class="fas fa-download"></i></a>
        `;
        // Prepend to show newest first
        container.insertBefore(div, container.firstChild);
    }
}

// Utility needed for chat escaping
class AppLogic {
    static escapeHTML(str) {
        return str.replace(/[&<>'"]/g, tag => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
        }[tag] || tag));
    }
}

document.addEventListener('DOMContentLoaded', () => {
    WebRTCManager.init();
});
