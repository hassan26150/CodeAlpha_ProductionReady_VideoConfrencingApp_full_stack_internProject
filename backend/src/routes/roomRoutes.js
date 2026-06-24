const express = require('express');
const router = express.Router();
const { createRoom, getRooms, joinRoom, endRoom } = require('../controllers/roomController');
const { protect } = require('../middleware/authMiddleware');

router.route('/')
    .post(protect, createRoom)
    .get(protect, getRooms);

router.post('/join', protect, joinRoom);
router.delete('/:code', protect, endRoom);

module.exports = router;
