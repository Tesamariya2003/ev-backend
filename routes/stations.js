// routes/stations.js
const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validation');
const stationController = require('../controllers/stationController');
const auth = require('../middleware/auth');

// Simple location validator
const locationValidator = (value) => {
  if (!value) throw new Error('Location is required');
  if (value.lat !== undefined && value.lng !== undefined) return true;
  if (value.type === "Point" && Array.isArray(value.coordinates) && value.coordinates.length === 2) return true;
  throw new Error('Invalid location format');
};

// Public routes
router.get('/active', stationController.getActiveStations);
router.get('/nearby', stationController.getNearbyStations);
router.get('/bounds', stationController.getStationsInBounds);
router.get('/:id', stationController.getStationById);

// Protected routes
router.post('/',
  auth,
  [
    body('name').notEmpty().withMessage('Station name is required'),
    body('licenseNo').notEmpty().withMessage('License number is required'),
    body('address').notEmpty().withMessage('Address is required'),
    body('location').custom(locationValidator),
    body('chargingTypes').isArray().withMessage('Charging types must be an array'),
    body('pricePerKwh').isFloat({ min: 0 }).withMessage('Price per kWh must be a positive number'),
    body('pricePerHour').isFloat({ min: 0 }).withMessage('Price per hour must be a positive number'),
  ],
  validate,
  stationController.createStation
);

router.get('/my-stations', auth, stationController.getMyStations);

router.put('/:id',
  auth,
  [
    body('name').optional().notEmpty().withMessage('Station name cannot be empty'),
    body('licenseNo').optional().notEmpty().withMessage('License number cannot be empty'),
    body('address').optional().notEmpty().withMessage('Address cannot be empty'),
    body('location').optional().custom(locationValidator),
    body('chargingTypes').optional().isArray().withMessage('Charging types must be an array'),
    body('pricePerKwh').optional().isFloat({ min: 0 }).withMessage('Price per kWh must be a positive number'),
    body('pricePerHour').optional().isFloat({ min: 0 }).withMessage('Price per hour must be a positive number'),
  ],
  validate,
  stationController.updateStation
);

router.put('/:stationId/location',
  auth,
  [
    body('lat').isFloat().withMessage('Latitude must be a number'),
    body('lng').isFloat().withMessage('Longitude must be a number'),
  ],
  validate,
  stationController.updateStationLocation
);

module.exports = router;