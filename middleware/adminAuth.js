const jwt = require("jsonwebtoken");
const User = require("../models/User");
const AppError = require("../utils/AppError");

module.exports = async (req, res, next) => {
  try {
    const token = req.header("Authorization")?.replace("Bearer ", "");
    if (!token) return next(new AppError("No token, authorization denied", 401));

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) return next(new AppError("User not found", 404));
    if (user.role !== "admin") return next(new AppError("Access denied: Admin only", 403));

    req.user = user;
    next();
  } catch (err) {
    next(new AppError("Invalid token", 401));
  }
};
