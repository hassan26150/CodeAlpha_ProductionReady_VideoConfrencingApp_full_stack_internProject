module.exports = (io) => {
    io.on('connection', (socket) => {
        console.log(`Socket connected: ${socket.id}`);

        socket.on('join-room', (roomId, user) => {
            socket.join(roomId);
            
            // Broadcast to others in the room
            socket.to(roomId).emit('user-connected', user, socket.id);

            // WebRTC Signaling
            socket.on('offer', (payload) => {
                // payload: { target: socketId, caller: socketId, sdp: offer, user }
                io.to(payload.target).emit('offer', payload);
            });

            socket.on('answer', (payload) => {
                // payload: { target: socketId, caller: socketId, sdp: answer }
                io.to(payload.target).emit('answer', payload);
            });

            socket.on('ice-candidate', (payload) => {
                io.to(payload.target).emit('ice-candidate', payload);
            });

            // Chat Message
            socket.on('send-message', (messageData) => {
                io.to(roomId).emit('receive-message', messageData);
            });

            // File Uploaded Notification
            socket.on('file-uploaded', (roomId) => {
                socket.to(roomId).emit('file-uploaded');
            });

            // Whiteboard Drawing
            socket.on('draw', (drawData) => {
                socket.to(roomId).emit('draw', drawData);
            });

            // Disconnect
            socket.on('disconnect', () => {
                socket.to(roomId).emit('user-disconnected', user, socket.id);
                console.log(`Socket disconnected: ${socket.id}`);
            });

            // End Meeting
            socket.on('end-meeting', () => {
                socket.to(roomId).emit('meeting-ended');
            });
        });
    });
};
