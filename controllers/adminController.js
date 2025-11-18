const User = require('../models/User');
const Station = require('../models/Station');
const Booking = require('../models/Booking');
const AppError = require('../utils/AppError');

// Get dashboard statistics
exports.getDashboardStats = async (req, res, next) => {
    try {
        const totalUsers = await User.countDocuments({ role: 'user' });
        const totalStations = await Station.countDocuments();
        const totalBookings = await Booking.countDocuments();
        const activeStations = await Station.countDocuments({ status: 'active' });
        const pendingStations = await Station.countDocuments({ status: 'pending' });

        // Calculate revenue (sum of all booking prices)
        const revenueResult = await Booking.aggregate([
            { $match: { status: 'completed' } },
            { $group: { _id: null, totalRevenue: { $sum: '$price' } } }
        ]);

        const totalRevenue = revenueResult.length > 0 ? revenueResult[0].totalRevenue : 0;

        res.json({
            success: true,
            data: {
                totalUsers,
                totalStations,
                totalBookings,
                activeStations,
                pendingStations,
                totalRevenue
            }
        });
    } catch (error) {
        next(error);
    }
};

// Get all users
exports.getAllUsers = async (req, res, next) => {
    try {
        const { page = 1, limit = 10, search = '' } = req.query;

        const query = { role: 'user' };
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } }
            ];
        }

        const users = await User.find(query)
            .select('-password')
            .sort({ createdAt: -1 })
            .limit(limit * 1)
            .skip((page - 1) * limit);

        const total = await User.countDocuments(query);

        res.json({
            success: true,
            users,
            totalPages: Math.ceil(total / limit),
            currentPage: parseInt(page),
            total
        });
    } catch (error) {
        next(error);
    }
};

// Block/Unblock user
exports.toggleUserStatus = async (req, res, next) => {
    try {
        const { userId } = req.params;
        const { isActive } = req.body;

        const user = await User.findById(userId);
        if (!user) {
            throw new AppError('User not found', 404);
        }

        user.isActive = isActive;
        await user.save();

        res.json({
            success: true,
            message: `User ${isActive ? 'activated' : 'blocked'} successfully`,
            data: user
        });
    } catch (error) {
        next(error);
    }
};

// Get all stations with filters
exports.getAllStations = async (req, res, next) => {
    try {
        const { page = 1, limit = 10, status, search = '' } = req.query;

        const query = {};
        if (status) query.status = status;
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { address: { $regex: search, $options: 'i' } }
            ];
        }

        const stations = await Station.find(query)
            .populate('owner', 'name')
            .sort({ createdAt: -1 })
            .limit(limit * 1)
            .skip((page - 1) * limit);

        const total = await Station.countDocuments(query);

        res.json({
            success: true,
            data: {
                stations,
                totalPages: Math.ceil(total / limit),
                currentPage: parseInt(page),
                total
            }
        });
    } catch (error) {
        next(error);
    }
};

// Approve/Reject station
exports.updateStationStatus = async (req, res, next) => {
    try {
        const { stationId } = req.params;
        const { status } = req.body;

        if (!['active', 'inactive', 'pending'].includes(status)) {
            throw new AppError('Invalid status', 400);
        }

        const station = await Station.findById(stationId);
        if (!station) {
            throw new AppError('Station not found', 404);
        }

        station.status = status;
        await station.save();

        res.json({
            success: true,
            message: `Station ${status} successfully`,
            data: station
        });
    } catch (error) {
        next(error);
    }
};

// Approve station
exports.approveStation = async (req, res, next) => {
    try {
        const station = await Station.findByIdAndUpdate(
            req.params.id,
            {
                status: 'active',
                // Create default slots when approving
                $setOnInsert: {
                    slots: Array.from({ length: 24 }, (_, i) => ({
                        startTime: `${i.toString().padStart(2, '0')}:00`,
                        endTime: `${(i + 1).toString().padStart(2, '0')}:00`,
                        status: 'available'
                    }))
                }
            },
            { new: true, upsert: false }
        );

        if (!station) {
            throw new AppError('Station not found', 404);
        }

        res.json({
            success: true,
            message: 'Station approved successfully',
            data: station
        });
    } catch (error) {
        next(error);
    }
};

// Get all bookings
exports.getAllBookings = async (req, res, next) => {
    try {
        const { page = 1, limit = 10, status, startDate, endDate } = req.query;

        const query = {};
        if (status) query.status = status;

        // Date range filter
        if (startDate || endDate) {
            query.createdAt = {};
            if (startDate) query.createdAt.$gte = new Date(startDate);
            if (endDate) query.createdAt.$lte = new Date(endDate);
        }

        const bookings = await Booking.find(query)
            .populate('userId', 'name email')
            .populate('stationId', 'name address')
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
    } catch (error) {
        next(error);
    }
};

// Delete station
exports.deleteStation = async (req, res, next) => {
    try {
        const { stationId } = req.params;

        const station = await Station.findById(stationId);
        if (!station) {
            throw new AppError('Station not found', 404);
        }

        // Delete all bookings associated with this station
        await Booking.deleteMany({ stationId });

        await Station.findByIdAndDelete(stationId);

        res.json({
            success: true,
            message: 'Station and associated bookings deleted successfully'
        });
    } catch (error) {
        next(error);
    }
};
exports.getRecentBookings = async (req, res) => {
  try {
    const bookings = await Booking.find()
      .populate("userId", "name")
      .populate("stationId", "name")
      .sort({ createdAt: -1 })
      .limit(5); // only latest 5

    res.status(200).json({ bookings });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
exports.getRevenue = async (req, res) => {
  try {
    // Total revenue = all confirmed bookings
    const total = await Booking.aggregate([
      { $match: { status: "confirmed" } },
      { $group: { _id: null, totalRevenue: { $sum: "$price" } } },
    ]);

    // Revenue per station
    const stationRevenue = await Booking.aggregate([
      { $match: { status: "confirmed" } },
      {
        $group: {
          _id: "$stationId",
          totalRevenue: { $sum: "$price" },
        },
      },
      {
        $lookup: {
          from: "stations",
          localField: "_id",
          foreignField: "_id",
          as: "station",
        },
      },
      {
        $project: {
          stationName: { $arrayElemAt: ["$station.name", 0] },
          totalRevenue: 1,
        },
      },
    ]);

    res.json({
      success: true,
      totalRevenue: total[0]?.totalRevenue || 0,
      stationRevenue,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};