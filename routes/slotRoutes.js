const express = require('express');
const router = express.Router();
const {
  createSlot,
  getAllSlots,
  getAvailableSlots,
  getSlotById,
  updateSlot,
  deleteSlot
} = require('../controllers/slotController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.get('/', getAllSlots);
router.get('/available', getAvailableSlots);
router.get('/:id', getSlotById);

// Admin-only routes
router.post('/', protect, adminOnly, createSlot);
router.put('/:id', protect, adminOnly, updateSlot);
router.delete('/:id', protect, adminOnly, deleteSlot);

module.exports = router;
