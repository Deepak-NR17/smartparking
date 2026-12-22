const mongoose = require('mongoose');

// Stores atomic sequence numbers (e.g. bookingId -> SP0001, SP0002...)
const counterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true
    },
    seq: {
      type: Number,
      default: 0
    }
  },
  {
    collection: 'counters',
    versionKey: false
  }
);

module.exports = mongoose.model('Counter', counterSchema);
