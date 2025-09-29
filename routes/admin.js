const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const auth = require('../middleware/auth');

// All admin routes require authentication
router.use(auth);

// Check if user is admin
const checkAdmin = (req, res, next) => {
    if (req.user.role !== 'admin') {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Admin role required.'
        });
    }
    next();
};

// Dashboard statistics
router.get('/dashboard/stats', checkAdmin, adminController.getDashboardStats);

// User management routes
router.get('/users', checkAdmin, adminController.getAllUsers);
router.patch('/users/:userId/status', checkAdmin, adminController.toggleUserStatus);

// Station management routes
router.get('/stations', checkAdmin, adminController.getAllStations);
router.patch('/stations/:stationId/status', checkAdmin, adminController.updateStationStatus);
router.patch('/stations/:id/approve', checkAdmin, adminController.approveStation);
router.delete('/stations/:stationId', checkAdmin, adminController.deleteStation);

// Booking management routes
router.get('/bookings', checkAdmin, adminController.getAllBookings);

module.exports = router;