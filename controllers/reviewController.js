const Review = require("../models/Review");
const Station = require("../models/Station");
const AppError = require("../utils/AppError");
const catchAsync = require("../utils/catchAsync");

// Create or update review
exports.createReview = catchAsync(async (req, res, next) => {
  const { stationId, rating, comment } = req.body;

  // Validate station exists
  const station = await Station.findById(stationId);
  if (!station) throw new AppError("Station not found", 404);

  // Upsert review
  const review = await Review.findOneAndUpdate(
    { user: req.user._id, station: stationId },
    { rating, comment },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  // Recalculate station average rating
  const agg = await Review.aggregate([
    { $match: { station: station._id } },
    { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);

  if (agg.length > 0) {
    station.averageRating = agg[0].avg;
    station.totalReviews = agg[0].count;
    await station.save();
  }

  res.status(201).json({ success: true, data: review });
});

// Get reviews for a station
exports.getStationReviews = catchAsync(async (req, res, next) => {
  const { stationId } = req.params;
  const reviews = await Review.find({ station: stationId })
    .populate("user", "name email")
    .sort({ createdAt: -1 });

  res.json({ success: true, data: reviews });
});

// Get all reviews for an owner’s stations
exports.getOwnerReviews = catchAsync(async (req, res, next) => {
  const ownerId = req.user._id;

  const stations = await Station.find({ owner: ownerId }).select("_id");
  const stationIds = stations.map((s) => s._id);

  const reviews = await Review.find({ station: { $in: stationIds } })
    .populate("user", "name email")
    .populate("station", "name")
    .sort({ createdAt: -1 });

  res.json({ success: true, data: reviews });
});
// Get all reviews written by the logged-in user
exports.getUserReviews = catchAsync(async (req, res, next) => {
  const reviews = await Review.find({ user: req.user._id })
    .populate("station", "name address") // include station name + address
    .sort({ createdAt: -1 });

  res.json({ success: true, data: reviews });
});
// Get all reviews (Admin)
exports.getAllReviews = catchAsync(async (req, res, next) => {
  const reviews = await Review.find()
    .populate("user", "name email")
    .populate("station", "name address")
    .sort({ createdAt: -1 });

  res.json({ success: true, data: reviews });
});
