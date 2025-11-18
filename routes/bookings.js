const express = require("express");
const router = express.Router();
const bookingController = require("../controllers/bookingController");
const auth = require("../middleware/auth");

// ✅ All routes below need authentication
router.use(auth);

// ---------------- USER ROUTES ----------------

// Create a new booking
router.post("/", bookingController.createBooking);

// Get all bookings for current logged-in user
router.get("/user", bookingController.getUserBookings);

// Cancel a booking (user only)
router.patch("/:bookingId/cancel", bookingController.cancelBooking);

// ---------------- OWNER ROUTES ----------------

// Get all bookings across all stations owned by this station owner
router.get("/owner", auth, bookingController.getOwnerBookings);

// Get bookings for a specific owned station
router.get(
  "/station/:stationId",
  auth,
  bookingController.getStationBookings
);

// Verify booking (via booking code)
router.get(
  "/verify/:bookingCode",
  auth,
  bookingController.verifyBooking
);

// ---------------- COMMON ----------------

// Get booking by ID (works for both user & owner)
router.get("/:bookingId", bookingController.getBookingById);

module.exports = router;
