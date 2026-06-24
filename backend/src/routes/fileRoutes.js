const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const FileShare = require('../models/FileShare');
const Room = require('../models/Room');
const { protect } = require('../middleware/authMiddleware');

// @desc    Upload a file to a room
// @route   POST /api/files/upload
// @access  Private
router.post('/upload', protect, upload.single('file'), async (req, res, next) => {
    try {
        if (!req.file) {
            res.status(400);
            throw new Error('Please upload a file');
        }

        const room = await Room.findOne({ code: req.body.roomCode });
        if (!room) {
            res.status(404);
            throw new Error('Room not found');
        }

        const fileShare = await FileShare.create({
            room: room._id,
            uploadedBy: req.user._id,
            fileName: req.file.originalname,
            fileUrl: `/uploads/${req.file.filename}`,
            fileSize: req.file.size,
            fileType: req.file.mimetype
        });

        await fileShare.populate('uploadedBy', 'name');

        res.status(201).json(fileShare);
    } catch (error) {
        next(error);
    }
});

// @desc    Get files for a room
// @route   GET /api/files/:roomCode
// @access  Private
router.get('/:roomCode', protect, async (req, res, next) => {
    try {
        const room = await Room.findOne({ code: req.params.roomCode });
        if (!room) {
            res.status(404);
            throw new Error('Room not found');
        }

        const files = await FileShare.find({ room: room._id })
            .populate('uploadedBy', 'name')
            .sort({ createdAt: -1 });
        res.json(files);
    } catch (error) {
        next(error);
    }
});

module.exports = router;
