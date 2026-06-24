require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const app = require('./src/app');
const connectDB = require('./src/config/db');

// Connect to MongoDB
connectDB();

const server = http.createServer(app);

// Configure Socket.io
const io = new Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST']
    }
});

require('./src/socket/socketHandler')(io);

const PORT = process.env.PORT || 5001;

server.listen(PORT, () => {
    console.log(`Video Conferencing Server running on port ${PORT}`);
});
