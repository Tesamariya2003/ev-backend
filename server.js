const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const requestId = require("./middleware/requestId");
const errorHandler = require("./middleware/errorHandler");
require("dotenv").config();

const MONGO_URL =
  process.env.MONGO_URL ||
  "mongodb+srv://ev_app_user:ev_charging_pw@evcharging.ykrl9l6.mongodb.net/EV_charging?retryWrites=true&w=majority&appName=evcharging";

/* --------------------------------------------
   🧩 MongoDB Connection
--------------------------------------------- */
mongoose
  .connect(MONGO_URL)
  .then(() => console.log("✅ MongoDB connected successfully"))
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err);
    process.exit(1);
  });

const app = express();

/* --------------------------------------------
   🧠 Security + Rate Limiting
--------------------------------------------- */
app.use(helmet());

const limiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 min
  max: 1000,
});
app.use(limiter);

/* --------------------------------------------
   🌍 Proper CORS Setup (Fix Image Blocking)
--------------------------------------------- */
const cors = require("cors");
app.use(
  cors({
    origin: ["http://localhost:3000", "https://chargequest.vercel.app"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["Content-Disposition"],
  })
);

/* --------------------------------------------
   📦 Body Parsers + Custom Middleware
--------------------------------------------- */
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestId);

/* --------------------------------------------
   🖼️ Static Image Handling (Fix Browser Block)
--------------------------------------------- */
app.use(
  "/uploads",
  (req, res, next) => {
    // ✅ Critical for Chrome to load backend images
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Cross-Origin-Resource-Policy", "cross-origin");
    next();
  },
  express.static(path.join(__dirname, "uploads"))
);

/* --------------------------------------------
   🚦 Routes
--------------------------------------------- */
app.use("/api/auth", require("./routes/auth"));
app.use("/api/stations", require("./routes/stations"));
app.use("/api/bookings", require("./routes/bookings"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/reviews", require("./routes/reviews"));
app.use("/api/owner", require("./routes/ownerRoutes"));
app.use("/api/profile", require("./routes/profile"));

/* --------------------------------------------
   🩺 Health Check
--------------------------------------------- */
app.get("/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || "development",
  });
});

/* --------------------------------------------
   🧯 Error Handler
--------------------------------------------- */
app.use(errorHandler);

/* --------------------------------------------
   🚀 Start Server
--------------------------------------------- */
const PORT = process.env.PORT || 5003;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || "development"}`);
});
