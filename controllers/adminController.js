const User = require('../models/User');
const ParkingSlot = require('../models/ParkingSlot');
const Booking = require('../models/Booking');

// @desc    Get Admin Dashboard summary statistics
// @route   GET /api/admin/dashboard
// @access  Private / Admin
const getDashboardStats = async (req, res, next) => {
  try {
    const [
      totalUsers,
      totalSlots,
      availableSlots,
      occupiedSlots,
      availableCarSlots,
      occupiedCarSlots,
      availableBikeSlots,
      occupiedBikeSlots,
      totalBookings,
      activeBookings,
      cancelledBookings,
      revenueResult
    ] = await Promise.all([
      User.countDocuments({ role: 'user' }),
      ParkingSlot.countDocuments(),
      ParkingSlot.countDocuments({ isOccupied: false, isActive: true }),
      ParkingSlot.countDocuments({ isOccupied: true }),
      ParkingSlot.countDocuments({ vehicleType: 'CAR', isOccupied: false, isActive: true }),
      ParkingSlot.countDocuments({ vehicleType: 'CAR', isOccupied: true }),
      ParkingSlot.countDocuments({ vehicleType: 'BIKE', isOccupied: false, isActive: true }),
      ParkingSlot.countDocuments({ vehicleType: 'BIKE', isOccupied: true }),
      Booking.countDocuments(),
      Booking.countDocuments({ status: 'BOOKED' }),
      Booking.countDocuments({ status: 'CANCELLED' }),
      Booking.aggregate([
        { $match: { status: 'BOOKED' } },
        { $group: { _id: null, totalRevenue: { $sum: '$totalAmount' } } }
      ])
    ]);

    const activeRevenue = revenueResult.length > 0 ? revenueResult[0].totalRevenue : 0;

    return res.status(200).json({
      success: true,
      stats: {
        users: {
          totalRegisteredUsers: totalUsers
        },
        slots: {
          total: totalSlots,
          available: availableSlots,
          occupied: occupiedSlots,
          car: {
            available: availableCarSlots,
            occupied: occupiedCarSlots
          },
          bike: {
            available: availableBikeSlots,
            occupied: occupiedBikeSlots
          }
        },
        bookings: {
          total: totalBookings,
          active: activeBookings,
          cancelled: cancelledBookings
        },
        revenue: {
          activeBookingsRevenue: activeRevenue
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all registered users (without password)
// @route   GET /api/admin/users
// @access  Private / Admin
const getAllUsers = async (req, res, next) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      count: users.length,
      users
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all bookings across all users
// @route   GET /api/admin/bookings
// @access  Private / Admin
const getAllBookings = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) {
      filter.status = String(req.query.status).toUpperCase().trim();
    }

    const bookings = await Booking.find(filter)
      .populate('user', 'name email phone role')
      .populate('slot', 'slotNumber vehicleType floor zone hourlyRate isOccupied')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: bookings.length,
      bookings
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getDashboardStats, getAllUsers, getAllBookings };
