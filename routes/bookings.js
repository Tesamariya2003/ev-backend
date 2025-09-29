const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validation');
const bookingController = require('../controllers/bookingController');
const auth = require('../middleware/auth');

// All booking routes require authentication
router.use(auth);

// User booking routes
router.post('/', [
  body('stationId').notEmpty().withMessage('Station ID is required'),
  body('slot.startTime').notEmpty().withMessage('Start time is required'),
  body('slot.endTime').notEmpty().withMessage('End time is required'),
  body('date').isISO8601().withMessage('Valid date is required'),
  body('chargingType').isIn(['AC', 'DC', 'Fast Charging']).withMessage('Invalid charging type'),
  validate
], bookingController.createBooking);

router.get('/user', bookingController.getUserBookings);
router.get('/:bookingId', bookingController.getBookingById);
router.patch('/:bookingId/cancel', bookingController.cancelBooking);

// Station owner routes - require station role
const checkStationOwner = (req, res, next) => {
    if (req.user.role !== 'station') {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Station owner role required.'
        });
    }
    next();
};

router.get('/station/:stationId', checkStationOwner, bookingController.getStationBookings);
router.get('/verify/:bookingCode', checkStationOwner, bookingController.verifyBooking);

module.exports = router;