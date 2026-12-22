const ParkingSlot = require('../models/ParkingSlot');

const VALID_VEHICLE_TYPES = ['CAR', 'BIKE'];

// @desc    Add a new parking slot (Admin)
// @route   POST /api/slots
// @access  Private / Admin
const createSlot = async (req, res, next) => {
  try {
    const { slotNumber, vehicleType, floor, zone, hourlyRate } = req.body;

    if (!slotNumber || !vehicleType || hourlyRate === undefined) {
      return res.status(400).json({
        success: false,
        message: 'slotNumber, vehicleType, and hourlyRate are required.'
      });
    }

    const normalizedType = String(vehicleType).toUpperCase().trim();
    if (!VALID_VEHICLE_TYPES.includes(normalizedType)) {
      return res.status(400).json({
        success: false,
        message: 'vehicleType must be either CAR or BIKE.'
      });
    }

    const numericRate = Number(hourlyRate);
    if (Number.isNaN(numericRate) || numericRate <= 0) {
      return res.status(400).json({
        success: false,
        message: 'hourlyRate must be a positive number.'
      });
    }

    const slot = await ParkingSlot.create({
      slotNumber: String(slotNumber).toUpperCase().trim(),
      vehicleType: normalizedType,
      floor: floor ? String(floor).trim() : 'Ground',
      zone: zone ? String(zone).toUpperCase().trim() : 'A',
      hourlyRate: numericRate,
      isOccupied: false,
      isActive: true
    });

    return res.status(201).json({
      success: true,
      message: 'Parking slot created successfully.',
      slot
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all parking slots (supports ?vehicleType=CAR&status=available|occupied)
// @route   GET /api/slots
// @access  Public
const getAllSlots = async (req, res, next) => {
  try {
    const filter = {};

    if (req.query.vehicleType) {
      const normalizedType = String(req.query.vehicleType).toUpperCase().trim();
      if (!VALID_VEHICLE_TYPES.includes(normalizedType)) {
        return res.status(400).json({
          success: false,
          message: 'vehicleType filter must be CAR or BIKE.'
        });
      }
      filter.vehicleType = normalizedType;
    }

    if (req.query.status === 'available') {
      filter.isOccupied = false;
      filter.isActive = true;
    } else if (req.query.status === 'occupied') {
      filter.isOccupied = true;
    }

    const slots = await ParkingSlot.find(filter).sort({ vehicleType: -1, slotNumber: 1 });

    const summary = {
      total: slots.length,
      available: slots.filter((s) => s.isActive && !s.isOccupied).length,
      occupied: slots.filter((s) => s.isOccupied).length,
      inactive: slots.filter((s) => !s.isActive).length
    };

    return res.status(200).json({
      success: true,
      summary,
      slots
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get only available parking slots (supports ?vehicleType=CAR|BIKE)
// @route   GET /api/slots/available
// @access  Public
const getAvailableSlots = async (req, res, next) => {
  try {
    const filter = { isOccupied: false, isActive: true };

    if (req.query.vehicleType) {
      const normalizedType = String(req.query.vehicleType).toUpperCase().trim();
      if (!VALID_VEHICLE_TYPES.includes(normalizedType)) {
        return res.status(400).json({
          success: false,
          message: 'vehicleType filter must be CAR or BIKE.'
        });
      }
      filter.vehicleType = normalizedType;
    }

    const slots = await ParkingSlot.find(filter).sort({ vehicleType: -1, slotNumber: 1 });

    return res.status(200).json({
      success: true,
      count: slots.length,
      slots
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single parking slot by ID
// @route   GET /api/slots/:id
// @access  Public
const getSlotById = async (req, res, next) => {
  try {
    const slot = await ParkingSlot.findById(req.params.id);
    if (!slot) {
      return res.status(404).json({
        success: false,
        message: 'Parking slot not found.'
      });
    }

    return res.status(200).json({
      success: true,
      slot
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update parking slot details (Admin)
// @route   PUT /api/slots/:id
// @access  Private / Admin
const updateSlot = async (req, res, next) => {
  try {
    const slot = await ParkingSlot.findById(req.params.id);
    if (!slot) {
      return res.status(404).json({
        success: false,
        message: 'Parking slot not found.'
      });
    }

    const { slotNumber, vehicleType, floor, zone, hourlyRate, isActive } = req.body;

    if (slotNumber !== undefined) slot.slotNumber = String(slotNumber).toUpperCase().trim();

    if (vehicleType !== undefined) {
      const normalizedType = String(vehicleType).toUpperCase().trim();
      if (!VALID_VEHICLE_TYPES.includes(normalizedType)) {
        return res.status(400).json({
          success: false,
          message: 'vehicleType must be either CAR or BIKE.'
        });
      }
      slot.vehicleType = normalizedType;
    }

    if (floor !== undefined) slot.floor = String(floor).trim();
    if (zone !== undefined) slot.zone = String(zone).toUpperCase().trim();

    if (hourlyRate !== undefined) {
      const numericRate = Number(hourlyRate);
      if (Number.isNaN(numericRate) || numericRate <= 0) {
        return res.status(400).json({
          success: false,
          message: 'hourlyRate must be a positive number.'
        });
      }
      slot.hourlyRate = numericRate;
    }

    if (isActive !== undefined) {
      if (slot.isOccupied && isActive === false) {
        return res.status(400).json({
          success: false,
          message: 'Cannot deactivate an occupied slot. Cancel its booking first.'
        });
      }
      slot.isActive = Boolean(isActive);
    }

    await slot.save();

    return res.status(200).json({
      success: true,
      message: 'Parking slot updated successfully.',
      slot
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete an unoccupied parking slot (Admin)
// @route   DELETE /api/slots/:id
// @access  Private / Admin
const deleteSlot = async (req, res, next) => {
  try {
    const slot = await ParkingSlot.findById(req.params.id);
    if (!slot) {
      return res.status(404).json({
        success: false,
        message: 'Parking slot not found.'
      });
    }

    if (slot.isOccupied) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete an occupied parking slot.'
      });
    }

    await slot.deleteOne();

    return res.status(200).json({
      success: true,
      message: `Parking slot ${slot.slotNumber} deleted successfully.`
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSlot,
  getAllSlots,
  getAvailableSlots,
  getSlotById,
  updateSlot,
  deleteSlot
};
