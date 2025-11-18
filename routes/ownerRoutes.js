const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const { body } = require("express-validator");
const { validate } = require("../middleware/validation");
const owner = require("../controllers/ownerController");
const Station = require("../models/Station");

// ✅ Require authentication for all owner routes
router.use(auth);

// ✅ Dashboard route (optional)
router.get("/dashboard", owner.dashboard);

// ✅ Create a new station (used by Flutter AddStationScreen)
router.post(
  "/station/add",
  [
    body("name").notEmpty().withMessage("Station name is required"),
    body("licenseNo").notEmpty().withMessage("License number is required"),
    body("address").notEmpty().withMessage("Address is required"),
    body("pricePerKwh")
      .isFloat({ min: 0 })
      .withMessage("Price per kWh must be a valid number"),
    body("chargingTypes")
      .isArray({ min: 1 })
      .withMessage("At least one charging type required"),
    body("location.coordinates")
      .isArray({ min: 2 })
      .withMessage("Invalid coordinates"),
    validate,
  ],
  async (req, res) => {
    try {
      const station = new Station({
        ...req.body,
        owner: req.user._id, // ✅ attach logged-in owner
      });
      await station.save();

      res.status(201).json({
        success: true,
        message: "Station added successfully",
        data: station,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({
        success: false,
        message: "Failed to add station",
        error: error.message,
      });
    }
  }
);

// ✅ Update slots
router.patch(
  "/slots",
  [body("slots").isArray().withMessage("Slots must be an array"), validate],
  owner.updateSlots
);

// ✅ Update pricing
router.patch(
  "/pricing",
  [body("pricePerKwh").isFloat({ min: 0 }).withMessage("Invalid price"), validate],
  owner.updatePricing
);

// ✅ Get all stations owned by this owner
router.get("/stations", async (req, res) => {
  try {
    const stations = await Station.find({ owner: req.user._id })
      .populate("owner", "name email")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: stations,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch owner stations",
      error: error.message,
    });
  }
});

// ✅ Update station info (for owners)
router.patch("/station/update", async (req, res) => {
  try {
    const station = await Station.findOneAndUpdate(
      { owner: req.user.id },
      { $set: req.body },
      { new: true }
    );

    if (!station) {
      return res.status(404).json({
        success: false,
        message: "Station not found for this owner",
      });
    }

    res.json({
      success: true,
      data: station,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to update station",
      error: error.message,
    });
  }
});

module.exports = router;
