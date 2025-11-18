const mongoose = require('mongoose');

const SlotSchema = new mongoose.Schema(
  {
    date: { type: Date, required: true },
    startTime: { type: String, required: true }, // e.g. "09:00"
    endTime: { type: String, required: true },   // e.g. "10:00"
    chargingType: {
      type: String,
      enum: ['AC', 'DC', 'FAST'],
      required: true,
    },
    status: {
      type: String,
      enum: ['available', 'booked', 'blocked'],
      default: 'available',
    },
  },
  { _id: false }
);

const PhotoSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    url: { type: String, required: true }, // e.g. `/uploads/stations/filename.png`
  },
  { _id: false }
);

const StationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    licenseNo: { type: String, required: true, unique: true },
    address: { type: String, required: true },

    // ✅ FIXED: allow multiple charging types
    chargingTypes: [{ type: String, enum: ['AC', 'DC', 'FAST'] }],

    pricePerKwh: { type: Number, required: true, default: 15 },

    // ⚡ NEW: per-type power ratings (kW)
    powerRatings: {
      AC: { type: Number, default: 22 },
      DC: { type: Number, default: 50 },
      FAST: { type: Number, default: 120 },
    },

    // ⏰ Station timings
    openingTime: { type: String, required: true },
    closingTime: { type: String, required: true },

    // 🕒 NEW: per-type slot durations (minutes)
    slotDurations: {
      AC: { type: Number, default: 60 },
      DC: { type: Number, default: 30 },
      FAST: { type: Number, default: 20 },
    },

    // 🌍 Location
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true }, // [lng, lat]
    },

    // 🧩 Slots
    slots: [SlotSchema],

    // 📸 Photos
    photos: [PhotoSchema],

    status: {
      type: String,
      enum: ['pending', 'active', 'suspended'],
      default: 'pending',
    },
    averageRating: { type: Number, default: 0 },
    totalReviews: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Virtuals
StationSchema.virtual('lat').get(function () {
  return this.location?.coordinates?.[1];
});
StationSchema.virtual('lng').get(function () {
  return this.location?.coordinates?.[0];
});

// Indexes
StationSchema.index({ location: '2dsphere' });
StationSchema.index({ name: 'text', address: 'text' });

module.exports =
  mongoose.models?.Station || mongoose.model("Station", StationSchema);
