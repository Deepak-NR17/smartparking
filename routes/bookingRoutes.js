const express = require('express');
const router = express.Router();
const {
  createBooking,
  getMyBookings,
  getBookingById,
  cancelBooking
} = require('../controllers/bookingController');
const { protect } = require('../middleware/authMiddleware');

// All booking routes require login (JWT)
router.post('/', protect, createBooking);
router.get('/my', protect, getMyBookings);
router.get('/:bookingId', protect, getBookingById);
router.patch('/:bookingId/cancel', protect, cancelBooking);

module.exports = router;
