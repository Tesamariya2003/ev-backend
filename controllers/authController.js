const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { body } = require('express-validator');
const { validate } = require('../middleware/validation');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');

// ✅ Hardcoded admin credentials (better keep in .env in real apps)
const ADMIN_EMAIL = "admin@evapp.com";
const ADMIN_PASSWORD = "admin123";

// ---------------- Token Helpers ----------------
const generateToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: "1d" });
};

const generateRefreshToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d" });
};


// ---------------- Register (user/station) ----------------
exports.register = [
  body('name').notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  validate,
  catchAsync(async (req, res, next) => {
    const { name, email, password, role, location } = req.body;

    // Prevent registering as admin
    if (role === 'admin') {
      throw new AppError('You cannot register as admin', 400);
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new AppError('User already exists', 400, 'USER_EXISTS');
    }

    // Create new user
    const user = new User({
      name,
      email,
      password,
      role,
      location
    });

    await user.save();

   const token = generateToken(user._id);
const refreshToken = generateRefreshToken(user._id);

    res.status(201).json({
      message: 'User registered successfully',
      token,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        location: user.location
      }
    });
  })
];

// ---------------- Login ----------------
exports.login = [
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required'),
  validate,
  catchAsync(async (req, res, next) => {
    const { email, password } = req.body;

    // 1️⃣ Admin login check
    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
     const token = jwt.sign({ role: "admin", email: ADMIN_EMAIL }, process.env.JWT_SECRET, { expiresIn: "1d" });
  const refreshToken = jwt.sign({ role: "admin", email: ADMIN_EMAIL }, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d" });


      return res.json({
        message: "Admin login successful",
        token,
        refreshToken,
        user: { name: "Super Admin", email: ADMIN_EMAIL, role: "admin" }
      });
    }

    // 2️⃣ Normal user/station login
    const user = await User.findOne({ email }).select("+password");
    if (!user) throw new AppError("Invalid credentials", 401);

    const isMatch = await user.comparePassword(password);
    if (!isMatch) throw new AppError("Invalid credentials", 401);

    if (!user.isActive) throw new AppError("Account is deactivated", 401);

   const token = generateToken(user._id);
const refreshToken = generateRefreshToken(user._id);

    res.json({
      message: "Login successful",
      token,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        location: user.location
      }
    });
  })
];

// ---------------- Get current user ----------------
exports.getMe = catchAsync(async (req, res, next) => {
  const user = req.user;

  // If admin (comes from JWT, not DB)
  if (user.role === "admin") {
    return res.json({
      name: "Super Admin",
      email: ADMIN_EMAIL,
      role: "admin"
    });
  }

  // Normal user from DB
  res.json({
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    location: user.location,
    isActive: user.isActive
  });
});

// ---------------- Refresh token ----------------
exports.refreshToken = catchAsync(async (req, res, next) => {
  const { refreshToken } = req.body;
  if (!refreshToken) throw new AppError("Refresh token required", 401);

  const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

  // Admin refresh
  if (decoded.role === "admin") {
    const payload = { role: "admin", email: ADMIN_EMAIL };
    const newToken = generateToken(payload);
    const newRefreshToken = generateRefreshToken(payload);

    return res.json({ token: newToken, refreshToken: newRefreshToken });
  }

  // User refresh
  const user = await User.findById(decoded.id).select("-password");
  if (!user) throw new AppError("Invalid refresh token", 401);

  const payload = { id: user._id, role: user.role };
  const newToken = generateToken(payload);
  const newRefreshToken = generateRefreshToken(payload);

  res.json({
    token: newToken,
    refreshToken: newRefreshToken
  });
});
