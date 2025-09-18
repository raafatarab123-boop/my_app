const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);
const CHAT_FILE = path.join(__dirname, 'chat-history.json');

// Load chat history
let chatHistory = [];
async function loadHistory() {
    try {
        const data = await fs.readFile(CHAT_FILE, 'utf8');
        chatHistory = JSON.parse(data);
    } catch (err) {
        chatHistory = [];
    }
}
loadHistory();

// Serve static files
app.use(express.static('public'));

// Handle connections
io.on('connection', (socket) => {
    console.log('User connected: ' + socket.id);

    // Send chat history to new user
    socket.emit('init history', chatHistory);

    // Set username
    socket.on('set username', (username) => {
        socket.username = username;
        socket.broadcast.emit('user joined', username);
        io.emit('user list', getAllUsernames());
    });

    // Public message
    socket.on('chat message', (data) => {
        const msg = {
            username: socket.username || 'Anonymous',
            text: data.text,
            timestamp: new Date().toISOString(),
            type: 'public'
        };
        chatHistory.push(msg);
        saveHistory();
        io.emit('chat message', msg);
    });

    // Private message
    socket.on('private message', (data) => {
        const msg = {
            from: socket.username || 'Anonymous',
            to: data.to,
            text: data.text,
            timestamp: new Date().toISOString(),
            type: 'private'
        };
        chatHistory.push(msg);
        saveHistory();
        io.to(getSocketIdByUsername(data.to)).emit('private message', msg);
        socket.emit('private message', msg); // Also show to sender
    });

    // Disconnect
    socket.on('disconnect', () => {
        if (socket.username) {
            socket.broadcast.emit('user left', socket.username);
            io.emit('user list', getAllUsernames());
        }
        console.log('User disconnected: ' + socket.id);
    });
});

// Helper functions
function getAllUsernames() {
    const users = [];
    for (let [id, socket] of io.of("/").sockets) {
        if (socket.username) users.push(socket.username);
    }
    return users;
}

function getSocketIdByUsername(username) {
    for (let [id, socket] of io.of("/").sockets) {
        if (socket.username === username) return id;
    }
    return null;
}

async function saveHistory() {
    try {
        await fs.writeFile(CHAT_FILE, JSON.stringify(chatHistory, null, 2));
    } catch (err) {
        console.error('Failed to save chat history:', err);
    }
}

const PORT = process.env.PORT || 5000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});