const jwt = require("jsonwebtoken");
const User = require("../models/User");

// ⚡ keep in sync with authController
const ADMIN_EMAIL = "admin@evapp.com";

const auth = async (req, res, next) => {
  try {
    const token = req.header("Authorization")?.replace("Bearer ", "");
    if (!token) {
      return res.status(401).json({ success: false, message: "No token provided" });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "fallback_secret");
    console.log("Decoded token:", decoded); // 👀 Debugging

    // ✅ Special case: admin (payload has role: "admin")
    if (decoded.role === "admin" && decoded.email === ADMIN_EMAIL) {
      req.user = {
        name: "Super Admin",
        email: ADMIN_EMAIL,
        role: "admin",
      };
      return next();
    }

    // ✅ Normal user/station (payload has id)
    if (!decoded.id) {
      return res.status(401).json({ success: false, message: "Invalid token payload" });
    }

    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      return res.status(401).json({ success: false, message: "Invalid token" });
    }

    req.user = user;
    next();
  } catch (err) {
    console.error("Auth error:", err.message);
    res.status(401).json({ success: false, message: "Token is not valid" });
  }
};

module.exports = auth;
