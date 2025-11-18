const express = require("express");
const router = express.Router();
const { body } = require("express-validator");
const { validate } = require("../middleware/validation");
const stationController = require("../controllers/stationController");
const auth = require("../middleware/auth");
const multer = require("multer");

// ---------------- Multer Config ----------------
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/stations/");
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    console.log("📸 Saving file:", uniqueSuffix + "-" + file.originalname);
    cb(null, uniqueSuffix + "-" + file.originalname);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Only image files are allowed!"), false);
    }
    cb(null, true);
  },
});

// ---------------- Validators ----------------
const stationValidators = [
  body("name").notEmpty().withMessage("Station name is required"),
  body("licenseNo").notEmpty().withMessage("License number is required"),
  body("address").notEmpty().withMessage("Address is required"),
  body("pricePerKwh")
    .isFloat({ min: 0 })
    .withMessage("Price per kWh must be a positive number"),

  // ✅ Custom validation for FormData JSON
  body("chargingTypes").custom((val) => {
    if (!val) throw new Error("Charging types are required");
    const parsed = typeof val === "string" ? JSON.parse(val) : val;
    if (!Array.isArray(parsed) || parsed.length === 0)
      throw new Error("At least one charging type is required");
    return true;
  }),

  // ✅ Validate location (stringified JSON from FormData)
  body("location").custom((val) => {
    if (!val) throw new Error("Location is required");
    const parsed = typeof val === "string" ? JSON.parse(val) : val;
    if (
      !parsed.type ||
      parsed.type !== "Point" ||
      !Array.isArray(parsed.coordinates) ||
      parsed.coordinates.length < 2
    ) {
      throw new Error("Invalid location format");
    }
    return true;
  }),

  validate,
];

// ---------------- Routes ----------------

// Public
router.get("/active", stationController.getActiveStations);
router.get("/nearby", stationController.getNearbyStations);
router.get("/nearest", stationController.getNearestStation);
router.get("/bounds", stationController.getStationsInBounds);

// Station owner routes
router.get("/mine", auth, stationController.getMyStations);

router.post(
  "/",
  auth,
  upload.array("photos", 5),
  stationValidators, // ✅ new validators
  stationController.createStation
);

router.patch(
  "/:id",
  auth,
  upload.array("photos", 5),
  validate,
  stationController.updateStation
);

router.patch("/:id/slot", auth, stationController.updateSlotStatus);

// ⚠️ Keep last
router.get("/:id", stationController.getStationById);

module.exports = router;
