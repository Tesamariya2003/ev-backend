// middleware/customValidators.js
const { body } = require('express-validator');

const locationValidator = (value, { req }) => {
  if (!value) {
    throw new Error('Location is required');
  }

  // Accept both { lat, lng } and GeoJSON formats
  if (value.lat !== undefined && value.lng !== undefined) {
    return true; // Valid { lat, lng } format
  }

  if (value.type === "Point" && value.coordinates && value.coordinates.length === 2) {
    return true; // Valid GeoJSON format
  }

  throw new Error('Invalid location format. Provide {lat, lng} or GeoJSON Point');
};

module.exports = {
  locationValidator: body('location').custom(locationValidator).withMessage('Invalid location format')
};