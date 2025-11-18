const { validationResult } = require("express-validator");

// ✅ Define the validation function properly
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    console.error("❌ Validation errors:", errors.array());
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array(),
    });
  }
  next();
}

module.exports = { validate };
