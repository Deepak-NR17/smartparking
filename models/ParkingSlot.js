const mongoose = require('mongoose');

const parkingSlotSchema = new mongoose.Schema(
  {
    slotNumber: {
      type: String,
      required: [true, 'Slot number is required'],
      unique: true,
      uppercase: true,
      trim: true
    },
    vehicleType: {
      type: String,
      required: [true, 'Vehicle type is required'],
      enum: {
        values: ['CAR', 'BIKE'],
        message: 'Vehicle type must be CAR or BIKE'
      },
      uppercase: true
    },
    floor: {
      type: String,
      trim: true,
      default: 'Ground'
    },
    zone: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'A'
    },
    hourlyRate: {
      type: Number,
      required: [true, 'Hourly rate is required'],
      min: [1, 'Hourly rate must be greater than 0']
    },
    isOccupied: {
      type: Boolean,
      default: false
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    collection: 'parkingslots'
  }
);

module.exports = mongoose.model('ParkingSlot', parkingSlotSchema);
