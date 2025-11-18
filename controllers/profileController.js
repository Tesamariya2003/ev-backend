const User = require('../models/User');

exports.me = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json({ success:true, data: user });
  } catch (e) { next(e); }
};

exports.update = async (req, res, next) => {
  try {
    const { name, phone, photo, location } = req.body;
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { name, phone, photo, location } },
      { new: true, select: '-password' }
    );
    res.json({ success:true, data: user });
  } catch (e) { next(e); }
};
