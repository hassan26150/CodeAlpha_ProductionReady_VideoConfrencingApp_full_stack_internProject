const Room = require('../models/Room');
const crypto = require('crypto');

// @desc    Create a new meeting room
// @route   POST /api/rooms
// @access  Private
const createRoom = async (req, res, next) => {
    try {
        const { name } = req.body;
        
        // Generate a random 8-character code
        const code = crypto.randomBytes(4).toString('hex').toUpperCase();

        const room = await Room.create({
            name: name || 'New Meeting',
            code,
            host: req.user._id,
            participants: [req.user._id]
        });

        res.status(201).json(room);
    } catch (error) {
        next(error);
    }
};

// @desc    Get user's active/past rooms
// @route   GET /api/rooms
// @access  Private
const getRooms = async (req, res, next) => {
    try {
        const rooms = await Room.find({ 
            $or: [{ host: req.user._id }, { participants: req.user._id }] 
        })
        .populate('host', 'name profilePic')
        .sort({ createdAt: -1 });

        res.json(rooms);
    } catch (error) {
        next(error);
    }
};

// @desc    Join a room by code
// @route   POST /api/rooms/join
// @access  Private
const joinRoom = async (req, res, next) => {
    try {
        const { code } = req.body;

        const room = await Room.findOne({ code });

        if (!room) {
            res.status(404);
            throw new Error('Room not found or invalid code');
        }

        if (room.isLocked && room.host.toString() !== req.user._id.toString()) {
            res.status(403);
            throw new Error('This room is locked by the host');
        }

        if (!room.participants.includes(req.user._id)) {
            room.participants.push(req.user._id);
            await room.save();
        }

        res.json(room);
    } catch (error) {
        next(error);
    }
};

// @desc    End/Delete a meeting room
// @route   DELETE /api/rooms/:code
// @access  Private
const endRoom = async (req, res, next) => {
    try {
        const room = await Room.findOne({ code: req.params.code });

        if (!room) {
            res.status(404);
            throw new Error('Room not found');
        }

        if (room.host.toString() !== req.user._id.toString()) {
            res.status(403);
            throw new Error('Only the host can end this meeting');
        }

        await Room.deleteOne({ _id: room._id });
        res.json({ message: 'Meeting ended successfully' });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createRoom,
    getRooms,
    joinRoom,
    endRoom
};
