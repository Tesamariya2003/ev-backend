const Station = require('../models/Station');
const Booking = require('../models/Booking');

exports.dashboard = async (req, res, next) => {
  try {
    const station = await Station.findOne({ owner: req.user.id });
    const bookings = await Booking.countDocuments({ stationId: station?._id });
    const revenueAgg = await Booking.aggregate([
      { $match: { stationId: station?._id } },
      { $group: { _id: null, revenue: { $sum: '$price' } } }
    ]);
    res.json({ success:true, data:{
      stationId: station?._id || null,
      bookings,
      revenue: revenueAgg[0]?.revenue || 0
    }});
  } catch (e) { next(e); }
};

exports.updateSlots = async (req, res, next) => {
  try {
    const { slots } = req.body;
    const station = await Station.findOneAndUpdate(
      { owner: req.user.id },
      { $set: { slots } },
      { new: true }
    );
    res.json({ success:true, data: station });
  } catch (e) { next(e); }
};

exports.updatePricing = async (req, res, next) => {
  try {
    const { pricePerKwh } = req.body;
    const station = await Station.findOneAndUpdate(
      { owner: req.user.id },
      { $set: { pricePerKwh } },
      { new: true }
    );
    res.json({ success:true, data: station });
  } catch (e) { next(e); }
};
