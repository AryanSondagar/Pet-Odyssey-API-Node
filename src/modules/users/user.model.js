const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true
        },
        email: {
            type: String,
            required: true,
            unique: true
        },
        password: {
            type: String,
            required: true
        },
        passwordResetTokenHash: { type: String, select: false, index: { sparse: true } },
        passwordResetExpiresAt: { type: Date, select: false },
        sessionVersion: { type: Number, default: 0 },
        role: {
            type: String,
            enum: ['user', 'admin'],
            default: 'user'
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
