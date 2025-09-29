// controllers/stationController.js
const Station = require('../models/Station');
const mongoose = require('mongoose');

// ✅ Make sure ALL functions are properly exported

// Get all active stations
exports.getActiveStations = async (req, res) => {
  try {
    const stations = await Station.find({ status: 'active' }).populate('owner', 'name');
    
    const stationsWithDetails = stations.map(station => ({
      ...station.toObject(),
      availableSlots: station.slots?.filter(slot => slot.status === 'available').length || 0
    }));

    res.json({
      success: true,
      stations: stationsWithDetails
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

// Get nearby stations
exports.getNearbyStations = async (req, res) => {
  try {
    const { lat, lng, radius = 10, chargingType, maxPrice } = req.query;

    if (!lat || !lng) {
      return res.status(400).json({
        success: false,
        message: 'Current location coordinates are required'
      });
    }

    const userLat = parseFloat(lat);
    const userLng = parseFloat(lng);

    let query = { status: 'active' };
    if (chargingType) query.chargingTypes = chargingType;
    if (maxPrice) query.pricePerHour = { $lte: parseFloat(maxPrice) };

    const stations = await Station.find(query).populate('owner', 'name');

    // Calculate distance for each station
    const nearbyStations = stations
      .map(station => {
        const distance = calculateDistance(
          userLat,
          userLng,
          station.location.coordinates[1],
          station.location.coordinates[0]
        );
        return {
          ...station.toObject(),
          distance: parseFloat(distance.toFixed(2)),
          availableSlots: station.slots?.filter(slot => slot.status === 'available').length || 0
        };
      })
      .filter(station => station.distance <= radius)
      .sort((a, b) => a.distance - b.distance);

    res.json({
      success: true,
      stations: nearbyStations
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

// Get stations in map bounds
exports.getStationsInBounds = async (req, res) => {
  try {
    const { north, south, east, west } = req.query;
    if (!north || !south || !east || !west) {
      return res.status(400).json({
        success: false,
        message: 'Map bounds are required'
      });
    }

    const stations = await Station.find({
      status: 'active',
      'location.coordinates.1': { $gte: parseFloat(south), $lte: parseFloat(north) },
      'location.coordinates.0': { $gte: parseFloat(west), $lte: parseFloat(east) }
    }).populate('owner', 'name');

    const stationsWithDetails = stations.map(station => ({
      ...station.toObject(),
      availableSlots: station.slots?.filter(slot => slot.status === 'available').length || 0
    }));

    res.json({
      success: true,
      stations: stationsWithDetails
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

// Get station by ID
exports.getStationById = async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid station ID format'
      });
    }

    const station = await Station.findById(id).populate('owner', 'name');
    
    if (!station) {
      return res.status(404).json({
        success: false,
        message: 'Station not found'
      });
    }

    res.json({
      success: true,
      station: {
        ...station.toObject(),
        availableSlots: station.slots?.filter(slot => slot.status === 'available').length || 0
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

// Create new station
exports.createStation = async (req, res) => {
  try {
    const { name, licenseNo, address, location, chargingTypes, pricePerKwh, pricePerHour } = req.body;

    // Check if license number already exists
    const existingStation = await Station.findOne({ licenseNo });
    if (existingStation) {
      return res.status(400).json({
        success: false,
        message: 'License number already registered'
      });
    }

    const station = new Station({
      name,
      owner: req.user._id,
      licenseNo,
      address,
      location: {
        type: 'Point',
        coordinates: [location.lng, location.lat]
      },
      chargingTypes,
      pricePerKwh,
      pricePerHour,
      status: 'pending'
    });

    await station.save();

    res.status(201).json({
      success: true,
      message: 'Station created successfully. Awaiting admin approval.',
      station
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

// Get user's stations
exports.getMyStations = async (req, res) => {
  try {
    console.log('🔍 getMyStations called - User ID:', req.user._id);
    console.log('🔍 User object:', req.user);
    
    const stations = await Station.find({ owner: req.user._id }).populate('owner', 'name');
    
    console.log('🔍 Found stations:', stations.length);
    console.log('🔍 Stations:', stations);

    const stationsWithDetails = stations.map(station => ({
      ...station.toObject(),
      availableSlots: station.slots?.filter(slot => slot.status === 'available').length || 0
    }));

    console.log('🔍 Sending response with stations:', stationsWithDetails.length);
    
    res.json({
      success: true,
      stations: stationsWithDetails
    });
  } catch (error) {
    console.error('❌ Error in getMyStations:', error);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

// Update station
exports.updateStation = async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid station ID format'
      });
    }

    const station = await Station.findById(id);
    
    if (!station) {
      return res.status(404).json({
        success: false,
        message: 'Station not found'
      });
    }

    // Check ownership
    if (station.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only update your own stations'
      });
    }

    const updates = { ...req.body };
    
    // Handle location format
    if (updates.location) {
      updates.location = {
        type: 'Point',
        coordinates: [updates.location.lng, updates.location.lat]
      };
    }

    // Remove restricted fields
    delete updates.owner;
    delete updates.status;
    delete updates._id;

    const updatedStation = await Station.findByIdAndUpdate(
      id,
      updates,
      { new: true, runValidators: true }
    ).populate('owner', 'name');

    res.json({
      success: true,
      message: 'Station updated successfully',
      station: updatedStation
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

// Update station location
exports.updateStationLocation = async (req, res) => {
  try {
    const { stationId } = req.params;
    const { lat, lng } = req.body;

    if (!mongoose.Types.ObjectId.isValid(stationId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid station ID format'
      });
    }

    if (lat === undefined || lng === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Latitude and Longitude are required'
      });
    }

    const station = await Station.findById(stationId);
    if (!station) {
      return res.status(404).json({
        success: false,
        message: 'Station not found'
      });
    }

    // Check ownership
    if (station.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only update your own stations'
      });
    }

    station.location = {
      type: 'Point',
      coordinates: [parseFloat(lng), parseFloat(lat)]
    };

    await station.save();

    res.json({
      success: true,
      message: 'Station location updated successfully',
      station
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
};

// Helper function for distance calculation
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}