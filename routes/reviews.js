const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const adminAuth = require("../middleware/adminAuth");
const reviewController = require("../controllers/reviewController");

/* ---------------- USER & OWNER ROUTES ---------------- */

// All routes below require user authentication
router.use(auth);

// ➕ Create or update a review
router.post("/", reviewController.createReview);

// 📍 Get all reviews for a specific station (public)
router.get("/station/:stationId", reviewController.getStationReviews);

// 🧑‍💼 Get all reviews for stations owned by the logged-in station owner
router.get("/owner", reviewController.getOwnerReviews);

// 👤 Get all reviews written by the logged-in user
router.get("/user", reviewController.getUserReviews);

/* ---------------- ADMIN ROUTES ---------------- */

// 🧑‍⚖️ Get all reviews (admin-only)
router.get("/admin/all", adminAuth, reviewController.getAllReviews);

module.exports = router;
