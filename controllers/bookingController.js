const Booking = require('../models/Booking');
const Station = require('../models/Station');
const User = require('../models/User');
const { body } = require('express-validator');
const { validate } = require('../middleware/validation');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');

// Create new booking
exports.createBooking = [
    body('stationId').notEmpty().withMessage('Station ID is required'),
    body('slot.startTime').notEmpty().withMessage('Start time is required'),
    body('slot.endTime').notEmpty().withMessage('End time is required'),
    body('date').isISO8601().withMessage('Valid date is required'),
    body('chargingType').isIn(['AC', 'DC', 'Fast Charging']).withMessage('Invalid charging type'),
    validate,
    catchAsync(async (req, res, next) => {
        const { stationId, slot, chargingType, date } = req.body;
        const userId = req.user._id;

        // Check if station exists
        const station = await Station.findById(stationId);
        if (!station) {
            throw new AppError('Station not found', 404, 'STATION_NOT_FOUND');
        }

        // Check if station is active
        if (station.status !== 'active') {
            throw new AppError('Station is not active', 400, 'STATION_NOT_ACTIVE');
        }

        // Check if slot is available in station's slots array
        const timeSlot = station.slots.find(s => 
            s.startTime === slot.startTime && 
            s.endTime === slot.endTime
        );

        if (!timeSlot || timeSlot.status !== 'available') {
            throw new AppError('Time slot is not available', 400, 'SLOT_NOT_AVAILABLE');
        }

        // Check for existing booking conflict
        const existingBooking = await Booking.findOne({
            stationId,
            'slot.date': new Date(date),
            'slot.startTime': slot.startTime,
            'slot.endTime': slot.endTime,
            status: { $in: ['confirmed', 'pending'] }
        });

        if (existingBooking) {
            throw new AppError('Slot is already booked', 409, 'BOOKING_CONFLICT');
        }

        // Calculate price
        const start = new Date(`1970-01-01T${slot.startTime}`);
        const end = new Date(`1970-01-01T${slot.endTime}`);
        const durationHours = (end - start) / (1000 * 60 * 60);
        const price = station.pricePerHour * durationHours;

        // Create booking
        const booking = new Booking({
            userId,
            stationId,
            stationName: station.name,
            slot: {
                startTime: slot.startTime,
                endTime: slot.endTime,
                date: new Date(date)
            },
            price,
            chargingType,
            status: 'confirmed'
        });

        await booking.save();

        // Update slot status to 'booked'
        await Station.findByIdAndUpdate(stationId, {
            $set: {
                'slots.$[elem].status': 'booked'
            }
        }, {
            arrayFilters: [
                { 
                    'elem.startTime': slot.startTime,
                    'elem.endTime': slot.endTime 
                }
            ]
        });

        res.status(201).json({
            success: true,
            message: 'Booking created successfully',
            data: booking
        });
    })
];

// Get user's bookings
exports.getUserBookings = catchAsync(async (req, res, next) => {
    const userId = req.user._id;
    const { page = 1, limit = 10, status } = req.query;

    const query = { userId };
    if (status) query.status = status;

    const bookings = await Booking.find(query)
        .populate('stationId', 'name address location chargingTypes')
        .sort({ createdAt: -1 })
        .limit(limit * 1)
        .skip((page - 1) * limit);

    const total = await Booking.countDocuments(query);

    res.json({
        success: true,
        data: {
            bookings,
            totalPages: Math.ceil(total / limit),
            currentPage: parseInt(page),
            total
        }
    });
});

// Get station's bookings
exports.getStationBookings = catchAsync(async (req, res, next) => {
    const stationId = req.params.stationId;
    const { page = 1, limit = 10, status } = req.query;

    // Verify station ownership
    const station = await Station.findOne({ _id: stationId, owner: req.user._id });
    if (!station) {
        throw new AppError('Station not found or access denied', 404);
    }

    const query = { stationId };
    if (status) query.status = status;

    const bookings = await Booking.find(query)
        .populate('userId', 'name email')
        .sort({ createdAt: -1 })
        .limit(limit * 1)
        .skip((page - 1) * limit);

    const total = await Booking.countDocuments(query);

    res.json({
        success: true,
        data: {
            bookings,
            totalPages: Math.ceil(total / limit),
            currentPage: parseInt(page),
            total
        }
    });
});

// Cancel booking
exports.cancelBooking = catchAsync(async (req, res, next) => {
    const { bookingId } = req.params;
    const userId = req.user._id;

    const booking = await Booking.findOne({ _id: bookingId, userId });
    if (!booking) {
        throw new AppError('Booking not found', 404);
    }

    // Check if booking can be cancelled (e.g., not in the past)
    const bookingDate = new Date(booking.slot.date);
    const now = new Date();

    if (bookingDate < now) {
        throw new AppError('Cannot cancel past bookings', 400);
    }

    booking.status = 'cancelled';
    await booking.save();

    res.json({
        success: true,
        message: 'Booking cancelled successfully',
        data: booking
    });
});

// Get booking by ID
exports.getBookingById = catchAsync(async (req, res, next) => {
    const { bookingId } = req.params;

    const booking = await Booking.findById(bookingId)
        .populate('userId', 'name email')
        .populate('stationId', 'name address location chargingTypes pricePerHour');

    if (!booking) {
        throw new AppError('Booking not found', 404);
    }

    // Check if user has permission to view this booking
    if (req.user.role === 'user' && booking.userId._id.toString() !== req.user._id.toString()) {
        throw new AppError('Access denied', 403);
    }

    if (req.user.role === 'station') {
        const station = await Station.findOne({ _id: booking.stationId, owner: req.user._id });
        if (!station) {
            throw new AppError('Access denied', 403);
        }
    }

    res.json({
        success: true,
        data: booking
    });
});

// Verify booking by code (for station owners)
exports.verifyBooking = catchAsync(async (req, res, next) => {
    const { bookingCode } = req.params;

    const booking = await Booking.findOne({ bookingCode })
        .populate('userId', 'name email')
        .populate('stationId', 'name address');

    if (!booking) {
        throw new AppError('Invalid booking code', 404);
    }

    // Verify station ownership
    const station = await Station.findOne({ _id: booking.stationId, owner: req.user._id });
    if (!station) {
        throw new AppError('Access denied to this booking', 403);
    }

    res.json({
        success: true,
        data: booking
    });
});