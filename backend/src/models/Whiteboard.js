const mongoose = require('mongoose');

const whiteboardSchema = new mongoose.Schema(
    {
        room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true, unique: true },
        drawingData: { type: Array, default: [] }
    },
    { timestamps: true }
);

module.exports = mongoose.model('Whiteboard', whiteboardSchema);
