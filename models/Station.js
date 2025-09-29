const mongoose = require('mongoose');

// Define the schema first
const StationSchema = new mongoose.Schema({
  name: String,
  owner: String,
  licenseNo: String,
  address: String,
  chargingTypes: [String],
  slots: [
    {
      startTime: String,
      endTime: String,
      status: { type: String, default: "available" },
    },
  ],
  pricePerKwh: Number,
  pricePerHour: Number,
  status: { type: String, default: "active" },

  // ✅ GeoJSON location
  location: {
    type: {
      type: String,
      enum: ["Point"],
      required: true,
    },
    coordinates: {
      type: [Number], // [lng, lat]
      required: true,
    },
  },
});

// ✅ Pre-save hook to format location if needed
StationSchema.pre('save', function(next) {
  // If location is provided as { lat, lng } instead of GeoJSON format
  if (this.location && !this.location.type && this.location.lat && this.location.lng) {
    this.location = {
      type: "Point",
      coordinates: [this.location.lng, this.location.lat]
    };
  }
  next();
});

// ✅ Create 2dsphere index for geospatial queries
StationSchema.index({ location: "2dsphere" });

// ✅ Create the model
const Station = mongoose.model("Station", StationSchema);

// ✅ Export the model
module.exports = Station;