const mongoose = require('mongoose');
const ParkingSlot = require('../models/ParkingSlot');
const Booking = require('../models/Booking');
const Counter = require('../models/Counter');

const VALID_VEHICLE_TYPES = ['CAR', 'BIKE'];

// Atomically generate sequential booking IDs: SP0001, SP0002, ...
const generateBookingId = async () => {
  const counter = await Counter.findByIdAndUpdate(
    'bookingId',
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `SP${String(counter.seq).padStart(4, '0')}`;
};

// Helper: find a booking by bookingId (e.g. SP0001) or MongoDB _id
const findBookingByParam = async (param) => {
  const normalized = String(param).trim().toUpperCase();
  if (/^SP\d+$/.test(normalized)) {
    return Booking.findOne({ bookingId: normalized }).populate('user', 'name email role').populate('slot');
  }
  if (mongoose.Types.ObjectId.isValid(param)) {
    return Booking.findById(param).populate('user', 'name email role').populate('slot');
  }
  return null;
};

// @desc    Automatically allocate a suitable parking slot and create booking
// @route   POST /api/bookings
// @access  Private
const createBooking = async (req, res, next) => {
  let allocatedSlot = null;

  try {
    const { vehicleType, vehicleNumber, startTime, endTime } = req.body;

    // 1. Basic required field validation
    if (!vehicleType || !vehicleNumber || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: 'vehicleType, vehicleNumber, startTime, and endTime are required.'
      });
    }

    // 2. Validate vehicle type compatibility
    const normalizedType = String(vehicleType).toUpperCase().trim();
    if (!VALID_VEHICLE_TYPES.includes(normalizedType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid vehicleType. Only CAR and BIKE are allowed.'
      });
    }

    // 3. Validate booking dates
    const start = new Date(startTime);
    const end = new Date(endTime);

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid startTime or endTime. Please use ISO date format (e.g. 2026-12-25T10:00:00Z).'
      });
    }

    if (end <= start) {
      return res.status(400).json({
        success: false,
        message: 'endTime must be later than startTime.'
      });
    }

    // 4. Calculate billable duration (rounded up to whole hours, minimum 1 hour)
    const durationMs = end.getTime() - start.getTime();
    const durationHours = Math.max(1, Math.ceil(durationMs / (1000 * 60 * 60)));

    // 5. ATOMIC smart parking allocation (prevents double booking under concurrent requests)
    allocatedSlot = await ParkingSlot.findOneAndUpdate(
      {
        vehicleType: normalizedType,
        isOccupied: false,
        isActive: true
      },
      {
        $set: { isOccupied: true }
      },
      {
        new: true,
        sort: { slotNumber: 1 }
      }
    );

    if (!allocatedSlot) {
      return res.status(409).json({
        success: false,
        message: `No available ${normalizedType} parking slot at the moment.`
      });
    }

    // 6. Generate unique booking ID and calculate parking fee
    const bookingId = await generateBookingId();
    const totalAmount = durationHours * allocatedSlot.hourlyRate;

    // 7. Save booking record
    const booking = await Booking.create({
      bookingId,
      user: req.user._id,
      slot: allocatedSlot._id,
      slotNumber: allocatedSlot.slotNumber,
      vehicleType: normalizedType,
      vehicleNumber: String(vehicleNumber).toUpperCase().trim(),
      startTime: start,
      endTime: end,
      durationHours,
      totalAmount,
      status: 'BOOKED'
    });

    return res.status(201).json({
      success: true,
      message: `Parking slot ${allocatedSlot.slotNumber} allocated successfully.`,
      booking: {
        id: booking._id,
        bookingId: booking.bookingId,
        slotNumber: booking.slotNumber,
        floor: allocatedSlot.floor,
        zone: allocatedSlot.zone,
        vehicleType: booking.vehicleType,
        vehicleNumber: booking.vehicleNumber,
        startTime: booking.startTime,
        endTime: booking.endTime,
        durationHours: booking.durationHours,
        hourlyRate: allocatedSlot.hourlyRate,
        totalAmount: booking.totalAmount,
        status: booking.status,
        createdAt: booking.createdAt
      }
    });
  } catch (error) {
    // Roll back slot occupation if booking creation fails after allocation
    if (allocatedSlot) {
      await ParkingSlot.findByIdAndUpdate(allocatedSlot._id, {
        $set: { isOccupied: false }
      });
    }
    next(error);
  }
};

// @desc    Get booking history for the logged-in user
// @route   GET /api/bookings/my
// @access  Private
const getMyBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ user: req.user._id })
      .populate('slot', 'slotNumber floor zone hourlyRate isOccupied')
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

// @desc    Get a single booking by bookingId (e.g. SP0001) or MongoDB _id
// @route   GET /api/bookings/:bookingId
// @access  Private (Owner or Admin)
const getBookingById = async (req, res, next) => {
  try {
    const booking = await findBookingByParam(req.params.bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.'
      });
    }

    const isOwner = booking.user._id.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to view this booking.'
      });
    }

    return res.status(200).json({
      success: true,
      booking
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel a booking and release the parking slot atomically
// @route   PATCH /api/bookings/:bookingId/cancel
// @access  Private (Owner or Admin)
const cancelBooking = async (req, res, next) => {
  try {
    const booking = await findBookingByParam(req.params.bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found.'
      });
    }

    const isOwner = booking.user._id.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to cancel this booking.'
      });
    }

    // Atomic status check prevents cancelling the same booking twice
    const cancelledBooking = await Booking.findOneAndUpdate(
      { _id: booking._id, status: 'BOOKED' },
      { $set: { status: 'CANCELLED', cancelledAt: new Date() } },
      { new: true }
    );

    if (!cancelledBooking) {
      return res.status(400).json({
        success: false,
        message: 'This booking is already cancelled.'
      });
    }

    // Release the parking slot so another user can book it
    const freedSlot = await ParkingSlot.findByIdAndUpdate(
      cancelledBooking.slot,
      { $set: { isOccupied: false } },
      { new: true }
    );

    return res.status(200).json({
      success: true,
      message: `Booking ${cancelledBooking.bookingId} cancelled. Slot ${cancelledBooking.slotNumber} is now available.`,
      booking: cancelledBooking,
      slot: freedSlot
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  getBookingById,
  cancelBooking
};
