const API_URL = 'http://localhost:5001/api';

class ApiService {
    static get token() {
        return localStorage.getItem('nexus_meet_token');
    }

    static get currentUser() {
        const userStr = localStorage.getItem('nexus_meet_user');
        return userStr ? JSON.parse(userStr) : null;
    }

    static setAuth(user, token) {
        localStorage.setItem('nexus_meet_user', JSON.stringify(user));
        localStorage.setItem('nexus_meet_token', token);
    }

    static logout() {
        localStorage.removeItem('nexus_meet_user');
        localStorage.removeItem('nexus_meet_token');
        document.body.innerHTML = '<div style="padding: 2rem; color: black; background: white;"><h1>Error: Logged out due to 401 Unauthorized API response!</h1></div>';
    }

    static async request(endpoint, options = {}) {
        const url = `${API_URL}${endpoint}`;
        const headers = options.headers || {};

        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }

        if (!(options.body instanceof FormData) && !headers['Content-Type']) {
            headers['Content-Type'] = 'application/json';
        }

        const config = {
            ...options,
            headers
        };

        if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
            config.body = JSON.stringify(config.body);
        }

        const response = await fetch(url, config);
        
        let data;
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.indexOf("application/json") !== -1) {
            data = await response.json();
        }

        if (!response.ok) {
            if (response.status === 401) {
                this.logout();
            }
            throw new Error(data?.message || 'Something went wrong');
        }

        return data;
    }

    static async login(email, password) {
        const data = await this.request('/auth/login', {
            method: 'POST',
            body: { email, password }
        });
        this.setAuth(data, data.token);
        return data;
    }

    static async register(name, username, email, password) {
        const data = await this.request('/auth/register', {
            method: 'POST',
            body: { name, username, email, password }
        });
        this.setAuth(data, data.token);
        return data;
    }

    static async getProfile() {
        return this.request('/auth/profile');
    }

    static async updateProfile(formData) {
        const data = await this.request('/auth/profile', {
            method: 'PUT',
            body: formData
        });
        this.setAuth(data, data.token);
        return data;
    }
}

// Global UI utilities
function showToast(message, type = 'success') {
    let container = document.querySelector('.toast-container');
    if (!container) {
        container = document.createElement('div');
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <i class="fas fa-${type === 'error' ? 'exclamation-circle' : 'check-circle'}"></i>
        <span>${message}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'fadeOut 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

class AuthManager {
    static requireAuth() {
        if (!ApiService.token || !ApiService.currentUser) {
            document.body.innerHTML = '<div style="padding: 2rem; color: black; background: white;"><h1>Error: AuthManager.requireAuth() failed. Missing token or currentUser!</h1></div>';
        }
    }

    static requireGuest() {
        if (ApiService.token) {
            window.location.href = 'dashboard.html';
        }
    }

    static updateNavLinks() {
        const container = document.getElementById('auth-links');
        if (!container) return;

        const user = ApiService.currentUser;
        if (user) {
            container.innerHTML = `
                <a href="dashboard.html">Dashboard</a>
                <div class="user-menu" style="display:flex; align-items:center; gap: 0.5rem; cursor:pointer;" onclick="window.location.href='profile.html'">
                    <img src="http://localhost:5001${user.profilePic}" style="width: 32px; height: 32px; border-radius: 50%; object-fit: cover;">
                    <span style="font-weight: 600;">${user.name.split(' ')[0]}</span>
                </div>
                <a href="#" onclick="ApiService.logout()" class="btn btn-outline" style="padding: 0.4rem 1rem;">Logout</a>
            `;
        } else {
            container.innerHTML = `
                <a href="login.html" style="font-weight: 500;">Log in</a>
                <a href="register.html" class="btn btn-primary" style="padding: 0.4rem 1rem;">Sign up</a>
            `;
        }
    }
}
