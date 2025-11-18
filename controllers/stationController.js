// controllers/stationController.js
const Station = require("../models/Station");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const { generateSlotsFor7Days } = require("../utils/generateSlots");
const AppError = require("../utils/AppError");
const catchAsync = require("../utils/catchAsync");

// Utility to convert meters to km
const metersToKm = (m) => (m || 0) / 1000;

/* ---------------------------------------------------------------------------
 * GET ACTIVE STATIONS
 * ---------------------------------------------------------------------------*/
exports.getActiveStations = async (req, res, next) => {
  try {
    const stations = await Station.find({ status: "active" }).populate(
      "owner",
      "name"
    );
    res.json({ success: true, data: stations });
  } catch (e) {
    next(e);
  }
};

/* ---------------------------------------------------------------------------
 * GET STATION BY ID (with booked slots)
 * ---------------------------------------------------------------------------*/
/* ---------------------------------------------------------------------------
 * GET STATION BY ID (Always return consistent bookedSlots)
 * ---------------------------------------------------------------------------*/
exports.getStationById = catchAsync(async (req, res, next) => {
  const station = await Station.findById(req.params.id)
    .select("-__v")
    .populate("owner", "name email");

  if (!station) {
    return next(new AppError("Station not found", 404));
  }

  // Normalize date/time helpers
  const normalizeDate = (d) => new Date(d).toISOString().split("T")[0];
  const normalizeTime = (t) => (t ? t.split(":").slice(0, 2).join(":") : "");

  // 🔍 Find all future bookings for this station
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const bookings = await Booking.find({
    stationId: station._id,
    status: { $in: ["confirmed", "pending"] },
    "slot.date": { $gte: today },
  });

  // 🟥 Normalize booked slot data for the frontend
  const bookedSlots = bookings.map((b) => ({
    startTime: normalizeTime(b.slot.startTime),
    endTime: normalizeTime(b.slot.endTime),
    date: normalizeDate(b.slot.date),
    chargingType: b.slot.chargingType?.toUpperCase?.() || "AC",
  }));

  // ✅ Return full station + consistent bookedSlots
  res.status(200).json({
    success: true,
    data: {
      ...station.toObject(),
      bookedSlots,
    },
  });
});

/* ---------------------------------------------------------------------------
 * CREATE STATION
 * ---------------------------------------------------------------------------*/
exports.createStation = async (req, res, next) => {
  try {
    let {
      name,
      licenseNo,
      address,
      chargingTypes,
      pricePerKwh,
      location,
      openingTime,
      closingTime,
      powerRatings,
      slotDurations,
    } = req.body;

    if (req.user.role !== "station") {
      return res.status(403).json({
        success: false,
        message: "Only station owners can create stations",
      });
    }

    pricePerKwh = Number(pricePerKwh);

    // Parse stringified inputs
    if (typeof chargingTypes === "string") {
      try {
        chargingTypes = JSON.parse(chargingTypes);
      } catch {
        chargingTypes = [chargingTypes];
      }
    }

    if (typeof powerRatings === "string") powerRatings = JSON.parse(powerRatings);
    if (typeof slotDurations === "string") slotDurations = JSON.parse(slotDurations);

    if (typeof location === "string") {
      try {
        location = JSON.parse(location);
      } catch {
        return res
          .status(400)
          .json({ success: false, message: "Invalid location format" });
      }
    }

    // Convert 12h to 24h
    function to24Hour(timeStr) {
      const [time, modifier] = timeStr.split(" ");
      let [hours, minutes] = time.split(":").map(Number);
      if (modifier?.toUpperCase() === "PM" && hours !== 12) hours += 12;
      if (modifier?.toUpperCase() === "AM" && hours === 12) hours = 0;
      return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
    }

    openingTime = to24Hour(openingTime);
    closingTime = to24Hour(closingTime);

    // Handle photos
    const photos = req.files
      ? req.files.map((f) => ({
          filename: f.filename,
          url: `/uploads/stations/${f.filename}`,
        }))
      : [];

    // Generate slots for 7 days for all charging types
    let allSlots = [];

    if (!chargingTypes || !Array.isArray(chargingTypes) || chargingTypes.length === 0) {
  throw new AppError("At least one charging type is required", 400);
}

// 🔥 Normalize all types to uppercase to match schema enum
chargingTypes = chargingTypes.map((t) => t.toString().trim().toUpperCase());

for (const type of chargingTypes) {
  if (!type) continue;

  const duration =
    type === "AC"
      ? slotDurations?.AC || 60
      : type === "DC"
      ? slotDurations?.DC || 30
      : slotDurations?.FAST || 20;

  const typeSlots = generateSlotsFor7Days(
    openingTime,
    closingTime,
    duration,
    [type]
  );

  // Ensure slot chargingType also uppercase
  typeSlots.forEach((s) => {
    s.chargingType = type.toUpperCase();
  });

  allSlots.push(...typeSlots);
}

    // Create station
    const station = await Station.create({
      name,
      licenseNo,
      address,
      chargingTypes,
      pricePerKwh,
      powerRatings,
      slotDurations,
      location,
      openingTime,
      closingTime,
      slots: allSlots,
      photos,
      owner: req.user._id,
      status: "pending",
    });

    res.status(201).json({
      success: true,
      message: "✅ Station created successfully and is pending admin approval.",
      data: station,
    });
  } catch (e) {
    console.error("❌ createStation error:", e);
    next(e);
  }
};

/* ---------------------------------------------------------------------------
 * UPDATE STATION (with role check + photo update)
 * ---------------------------------------------------------------------------*/
exports.updateStation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const update = req.body;

    const station = await Station.findById(id);
    if (!station)
      return res.status(404).json({ success: false, message: "Station not found" });

    const isOwner = String(station.owner) === String(req.user._id);
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to update this station",
      });
    }

    if (update.name) station.name = update.name;
    if (update.address) station.address = update.address;
    if (update.pricePerKwh) station.pricePerKwh = update.pricePerKwh;

if (update.chargingTypes) {
  try {
    station.chargingTypes =
      typeof update.chargingTypes === "string"
        ? JSON.parse(update.chargingTypes)
        : update.chargingTypes;
  } catch {
    station.chargingTypes = [update.chargingTypes];
  }

  // ✅ Normalize after parsing
  station.chargingTypes = station.chargingTypes.map((t) =>
    t.toString().trim().toUpperCase()
  );
}


    if (req.files && req.files.length > 0) {
      station.photos = req.files.map((f) => ({
        filename: f.filename,
        url: `/uploads/stations/${f.filename}`,
      }));
    }

    await station.save();

    res.json({
      success: true,
      message: "Station updated successfully",
      data: station,
    });
  } catch (e) {
    console.error("❌ updateStation error:", e);
    next(e);
  }
};

/* ---------------------------------------------------------------------------
 * GET NEARBY STATIONS
 * ---------------------------------------------------------------------------*/
exports.getNearbyStations = async (req, res, next) => {
  try {
    let { lat, lng, radius = 10, chargingType, maxPrice } = req.query;

    lat = parseFloat(lat);
    lng = parseFloat(lng);
    radius = parseFloat(radius);

    if (isNaN(lat) || isNaN(lng)) {
      return res.status(400).json({
        success: false,
        message: "Latitude and longitude are required as query params.",
      });
    }

    const pipeline = [
      {
        $geoNear: {
          near: { type: "Point", coordinates: [lng, lat] },
          distanceField: "distanceMeters",
          spherical: true,
          maxDistance: radius * 1000,
          query: { status: "active" },
        },
      },
      ...(chargingType ? [{ $match: { chargingTypes: chargingType } }] : []),
      ...(maxPrice
        ? [{ $match: { pricePerKwh: { $lte: Number(maxPrice) } } }]
        : []),
      {
        $addFields: {
          distanceKm: { $divide: ["$distanceMeters", 1000] },
          availableSlots: {
            $size: {
              $filter: {
                input: "$slots",
                as: "s",
                cond: { $eq: ["$$s.status", "available"] },
              },
            },
          },
        },
      },
      { $project: { distanceMeters: 0, __v: 0 } },
    ];

    const stations = await Station.aggregate(pipeline);
    res.json({ success: true, count: stations.length, data: stations });
  } catch (e) {
    console.error("❌ Error in getNearbyStations:", e);
    next(e);
  }
};

/* ---------------------------------------------------------------------------
 * GET NEAREST STATION
 * ---------------------------------------------------------------------------*/
exports.getNearestStation = async (req, res, next) => {
  try {
    const { lat, lng } = req.query;
    if (!lat || !lng)
      return res
        .status(400)
        .json({ success: false, message: "lat,lng required" });

    const result = await Station.aggregate([
      {
        $geoNear: {
          near: { type: "Point", coordinates: [parseFloat(lng), parseFloat(lat)] },
          distanceField: "distanceMeters",
          spherical: true,
          query: { status: "active" },
        },
      },
      { $addFields: { distanceKm: { $divide: ["$distanceMeters", 1000] } } },
      { $sort: { distanceMeters: 1 } },
      { $limit: 1 },
    ]);

    res.json({ success: true, data: result[0] || null });
  } catch (e) {
    next(e);
  }
};

/* ---------------------------------------------------------------------------
 * GET STATIONS IN BOUNDS
 * ---------------------------------------------------------------------------*/
exports.getStationsInBounds = async (req, res, next) => {
  try {
    const { north, south, east, west } = req.query;
    if ([north, south, east, west].some((v) => v === undefined)) {
      return res
        .status(400)
        .json({ success: false, message: "north,south,east,west required" });
    }
    const stations = await Station.find({
      location: {
        $geoWithin: {
          $box: [
            [parseFloat(west), parseFloat(south)],
            [parseFloat(east), parseFloat(north)],
          ],
        },
      },
      status: "active",
    });
    res.json({ success: true, data: stations });
  } catch (e) {
    next(e);
  }
};

/* ---------------------------------------------------------------------------
 * GET MY STATIONS
 * ---------------------------------------------------------------------------*/
exports.getMyStations = async (req, res, next) => {
  try {
    const stations = await Station.find({ owner: req.user._id }).populate(
      "owner",
      "name email"
    );

    res.status(200).json({
      success: true,
      count: stations.length,
      data: stations,
    });
  } catch (e) {
    next(e);
  }
};

/* ---------------------------------------------------------------------------
 * UPDATE SLOT STATUS
 * ---------------------------------------------------------------------------*/
exports.updateSlotStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { date, startTime, endTime, chargingType, status } = req.body;

    const station = await Station.findOneAndUpdate(
      { _id: id, owner: req.user._id },
      {
        $set: { "slots.$[elem].status": status },
      },
      {
        arrayFilters: [
          {
            "elem.date": new Date(date),
            "elem.startTime": startTime,
            "elem.endTime": endTime,
            "elem.chargingType": chargingType,
          },
        ],
        new: true,
      }
    );

    if (!station) {
      return res
        .status(404)
        .json({ success: false, message: "Station or slot not found" });
    }

    res.json({
      success: true,
      message: "Slot updated successfully",
      data: station,
    });
  } catch (err) {
    next(err);
  }
};
