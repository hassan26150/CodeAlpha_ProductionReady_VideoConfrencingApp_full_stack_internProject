const mongoose = require('mongoose');

const fileShareSchema = new mongoose.Schema(
    {
        room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
        uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        fileName: { type: String, required: true },
        fileUrl: { type: String, required: true },
        fileSize: { type: Number, required: true },
        fileType: { type: String, required: true }
    },
    { timestamps: true }
);

module.exports = mongoose.model('FileShare', fileShareSchema);
