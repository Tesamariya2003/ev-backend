const mongoose = require('mongoose');

// Define the schema first
const bookingSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    stationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Station',
        required: true
    },
    stationName: {
        type: String,
        required: true
    },
    slot: {
        startTime: { type: String, required: true },
        endTime: { type: String, required: true },
        date: { type: Date, required: true }
    },
    price: {
        type: Number,
        required: true
    },
    status: {
        type: String,
        enum: ['confirmed', 'cancelled', 'completed'],
        default: 'confirmed'
    },
    bookingCode: {
        type: String,
        unique: true
    },
    chargingType: {
        type: String,
        enum: ['AC', 'DC', 'Fast Charging'],
        required: true
    }
}, { timestamps: true });

// Generate unique booking code before saving
bookingSchema.pre('save', function(next) {
    if (!this.bookingCode) {
        const random = Math.random().toString(36).substr(2, 9).toUpperCase();
        this.bookingCode = `EV-${random}`;
    }
    next();
});

// ✅ Create the model
const Booking = mongoose.model("Booking", bookingSchema);

// ✅ Export the model
module.exports = Booking;