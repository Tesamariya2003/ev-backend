const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    stationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Station',
      required: true,
    },
    stationName: {
      type: String,
      required: true,
    },
    slot: {
      date: { type: Date, required: true },
      startTime: { type: String, required: true },
      endTime: { type: String, required: true },
      chargingType: {
        type: String,
        enum: ['AC', 'DC', 'FAST'],
        required: true,
      },
    },
    price: {
      type: Number,
      required: true,
    },
    energyUsedKWh: { type: Number, default: 0 },
totalCost: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['confirmed', 'cancelled', 'completed'],
      default: 'confirmed',
    },
    bookingCode: {
      type: String,
      unique: true,
    },
  },
  { timestamps: true }
);

// Generate unique booking code before saving
bookingSchema.pre('save', function (next) {
  if (!this.bookingCode) {
    const random = Math.random().toString(36).substr(2, 9).toUpperCase();
    this.bookingCode = `EV-${random}`;
  }
  next();
});

const Booking = mongoose.model('Booking', bookingSchema);
module.exports = Booking;
