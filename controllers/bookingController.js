// controllers/bookingController.js
const Booking = require("../models/Booking");
const Station = require("../models/Station");
const Review = require("../models/Review");
const catchAsync = require("../utils/catchAsync");
const AppError = require("../utils/AppError");
const { body } = require("express-validator");
const { validate } = require("../middleware/validation");

/* ----------------------------------------------------------------------------- 
 * CREATE BOOKING
 * ---------------------------------------------------------------------------*/
exports.createBooking = [
  body("stationId").notEmpty().withMessage("Station ID is required"),
  body("slot.startTime").notEmpty().withMessage("Start time is required"),
  body("slot.endTime").notEmpty().withMessage("End time is required"),
  body("date").isISO8601().withMessage("Valid date is required"),
  body("chargingType")
    .isIn(["AC", "DC", "FAST"])
    .withMessage("Invalid charging type"),
  validate,

  catchAsync(async (req, res) => {
    const { stationId, slot, chargingType, date } = req.body;
    const userId = req.user._id;

    // ✅ Validate station
    const station = await Station.findById(stationId);
    if (!station) throw new AppError("Station not found", 404);
    if (station.status && station.status !== "active")
      throw new AppError("Station is not active", 400);

    // ✅ Normalize inputs
    const normalizedType = chargingType.toUpperCase();
    const slotDate = new Date(date);
    slotDate.setHours(0, 0, 0, 0);

    const normalizeTime = (t) => t.split(":").slice(0, 2).join(":");
    const normalizedStart = normalizeTime(slot.startTime);
    const normalizedEnd = normalizeTime(slot.endTime);

    // ✅ Validate slot exists in station slots
    const slotMatch = (station.slots || []).find(
      (s) =>
        new Date(s.date).toISOString().split("T")[0] ===
          slotDate.toISOString().split("T")[0] &&
        normalizeTime(s.startTime) === normalizedStart &&
        normalizeTime(s.endTime) === normalizedEnd &&
        s.chargingType?.toUpperCase?.() === normalizedType
    );

    if (!slotMatch || (slotMatch.status && slotMatch.status !== "available")) {
      throw new AppError("Selected slot is not available", 400);
    }

    // ✅ Prevent double booking (same slot, same station, same date)
    const existingBooking = await Booking.findOne({
      stationId,
      "slot.date": slotDate,
      "slot.startTime": normalizedStart,
      "slot.endTime": normalizedEnd,
      "slot.chargingType": normalizedType,
      status: { $in: ["confirmed", "pending"] },
    });

    if (existingBooking) {
      console.log("⚠️ Duplicate booking detected:", {
        date: existingBooking.slot.date,
        start: existingBooking.slot.startTime,
        end: existingBooking.slot.endTime,
        type: existingBooking.slot.chargingType,
      });
      throw new AppError("Slot already booked", 409);
    }

    // ✅ Calculate energy & cost
    const start = new Date(`1970-01-01T${normalizedStart}:00Z`);
    const end = new Date(`1970-01-01T${normalizedEnd}:00Z`);
    const durationHours = (end - start) / (1000 * 60 * 60);

    if (durationHours <= 0) throw new AppError("Invalid slot duration", 400);

    const power =
      normalizedType === "AC"
        ? station.powerRatings?.AC || 22
        : normalizedType === "DC"
        ? station.powerRatings?.DC || 50
        : station.powerRatings?.Fast || 120;

    const energyUsedKWh = power * durationHours;
    const totalCost = energyUsedKWh * (station.pricePerKwh || 15);

    // ✅ Create booking
    const booking = await Booking.create({
      userId,
      stationId,
      stationName: station.name,
      slot: {
        startTime: normalizedStart,
        endTime: normalizedEnd,
        date: slotDate,
        chargingType: normalizedType,
      },
      price: totalCost,
      energyUsedKWh,
      totalCost,
      chargingType: normalizedType,
      status: "confirmed",
    });

    // ✅ Update slot status → "booked"
    await Station.updateOne(
      { _id: stationId },
      {
        $set: { "slots.$[elem].status": "booked" },
      },
      {
        arrayFilters: [
          {
            "elem.date": slotDate,
            "elem.startTime": normalizedStart,
            "elem.endTime": normalizedEnd,
            "elem.chargingType": normalizedType,
          },
        ],
      }
    );

    console.log(`🟢 Slot ${normalizedStart}-${normalizedEnd} marked as booked`);

    res.status(201).json({
      success: true,
      message: "✅ Booking created successfully",
      data: booking,
    });
  }),
];

/* ----------------------------------------------------------------------------- 
 * GET USER BOOKINGS
 * ---------------------------------------------------------------------------*/
exports.getUserBookings = catchAsync(async (req, res) => {
  const userId = req.user._id;
  const { page = 1, limit = 10, status } = req.query;

  const query = { userId };
  if (status) query.status = status;

  const bookings = await Booking.find(query)
    .populate("stationId", "name address location chargingTypes photos pricePerKwh")
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await Booking.countDocuments(query);

  res.json({
    success: true,
    data: {
      bookings,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      total,
    },
  });
});

/* ----------------------------------------------------------------------------- 
 * GET STATION BOOKINGS (owner-only)
 * ---------------------------------------------------------------------------*/
exports.getStationBookings = catchAsync(async (req, res) => {
  const { stationId } = req.params;
  const { page = 1, limit = 10, status } = req.query;

  const station = await Station.findOne({ _id: stationId, owner: req.user._id });
  if (!station) throw new AppError("Station not found or access denied", 404);

  const query = { stationId };
  if (status) query.status = status;

  const bookings = await Booking.find(query)
    .populate("userId", "name email")
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await Booking.countDocuments(query);

  res.json({
    success: true,
    data: {
      bookings,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      total,
    },
  });
});

/* ----------------------------------------------------------------------------- 
 * CANCEL BOOKING (with reason)
 * ---------------------------------------------------------------------------*/
exports.cancelBooking = catchAsync(async (req, res) => {
  const { bookingId } = req.params;
  const { reason } = req.body;
  const userId = req.user._id;

  const booking = await Booking.findOne({ _id: bookingId, userId });
  if (!booking) throw new AppError("Booking not found", 404);

  const slotDate = new Date(booking.slot.date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (slotDate < today) throw new AppError("Cannot cancel past bookings", 400);

  booking.status = "cancelled";
  if (reason) booking.cancellationReason = reason;
  await booking.save();

  // ✅ Mark slot as available again
  await Station.findByIdAndUpdate(
    booking.stationId,
    { $set: { "slots.$[elem].status": "available" } },
    {
      arrayFilters: [
        {
          "elem.date": booking.slot.date,
          "elem.startTime": booking.slot.startTime,
          "elem.endTime": booking.slot.endTime,
          "elem.chargingType": booking.slot.chargingType,
        },
      ],
    }
  );

  res.json({
    success: true,
    message: "Booking cancelled successfully",
    data: booking,
  });
});

/* ----------------------------------------------------------------------------- 
 * GET BOOKING BY ID
 * ---------------------------------------------------------------------------*/
exports.getBookingById = catchAsync(async (req, res) => {
  const { bookingId } = req.params;

  const booking = await Booking.findById(bookingId)
    .populate("userId", "name email")
    .populate("stationId", "name address location chargingTypes pricePerKwh");

  if (!booking) throw new AppError("Booking not found", 404);

  // Permission checks
  if (req.user.role === "user" && booking.userId._id.toString() !== req.user._id.toString())
    throw new AppError("Access denied", 403);

  if (req.user.role === "station") {
    const station = await Station.findOne({
      _id: booking.stationId,
      owner: req.user._id,
    });
    if (!station) throw new AppError("Access denied", 403);
  }

  res.json({ success: true, data: booking });
});
/* ----------------------------------------------------------------------------- 
 * GET ALL BOOKINGS FOR OWNER (all stations)
 * ---------------------------------------------------------------------------*/
exports.getOwnerBookings = catchAsync(async (req, res) => {
  const ownerId = req.user._id;
  const { page = 1, limit = 10, status } = req.query;

  const ownedStations = await Station.find({ owner: ownerId }).select("_id");
  const stationIds = ownedStations.map((s) => s._id);

  if (stationIds.length === 0) {
    return res.json({
      success: true,
      data: {
        bookings: [],
        total: 0,
        totalPages: 0,
        currentPage: parseInt(page),
      },
    });
  }

  const query = { stationId: { $in: stationIds } };
  if (status) query.status = status;

  const bookings = await Booking.find(query)
    .populate("userId", "name email")
    .populate({
      path: "stationId",
      select: "name address chargingTypes photos pricePerKwh",
    })
    .sort({ createdAt: -1 })
    .limit(limit * 1)
    .skip((page - 1) * limit);

  const total = await Booking.countDocuments(query);

  res.json({
    success: true,
    data: {
      bookings,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      total,
    },
  });
});

/* ----------------------------------------------------------------------------- 
 * VERIFY BOOKING (for station owners)
 * ---------------------------------------------------------------------------*/
exports.verifyBooking = catchAsync(async (req, res) => {
  const { bookingCode } = req.params;

  const booking = await Booking.findOne({ bookingCode })
    .populate("userId", "name email")
    .populate("stationId", "name address");

  if (!booking) throw new AppError("Invalid booking code", 404);

  const station = await Station.findOne({
    _id: booking.stationId,
    owner: req.user._id,
  });
  if (!station) throw new AppError("Access denied", 403);

  res.json({ success: true, data: booking });
});

/* ----------------------------------------------------------------------------- 
 * AUTO MARK BOOKINGS AS COMPLETED
 * ---------------------------------------------------------------------------*/
exports.autoCompleteBookings = catchAsync(async () => {
  const now = new Date();
  const result = await Booking.updateMany(
    { status: "confirmed", "slot.date": { $lte: now } },
    { $set: { status: "completed" } }
  );
  console.log(`✅ Auto-marked ${result.modifiedCount} bookings as completed`);
});
