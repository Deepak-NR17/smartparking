const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const User = require('./models/User');
const ParkingSlot = require('./models/ParkingSlot');
const Counter = require('./models/Counter');

dotenv.config();

const sampleSlots = [
  { slotNumber: 'C-101', vehicleType: 'CAR', floor: 'Ground', zone: 'A', hourlyRate: 50 },
  { slotNumber: 'C-102', vehicleType: 'CAR', floor: 'Ground', zone: 'A', hourlyRate: 50 },
  { slotNumber: 'C-103', vehicleType: 'CAR', floor: 'First', zone: 'B', hourlyRate: 60 },
  { slotNumber: 'B-101', vehicleType: 'BIKE', floor: 'Ground', zone: 'C', hourlyRate: 20 },
  { slotNumber: 'B-102', vehicleType: 'BIKE', floor: 'Ground', zone: 'C', hourlyRate: 20 },
  { slotNumber: 'B-103', vehicleType: 'BIKE', floor: 'Ground', zone: 'C', hourlyRate: 20 }
];

const seedDatabase = async () => {
  try {
    await connectDB();

    // Create default Admin account if it doesn't exist
    const adminEmail = 'admin@smartpark.com';
    let admin = await User.findOne({ email: adminEmail });
    if (!admin) {
      admin = await User.create({
        name: 'SmartPark Admin',
        email: adminEmail,
        password: 'Admin@123',
        phone: '9999999999',
        role: 'admin'
      });
      console.log(`Created admin user: ${adminEmail} / Admin@123`);
    } else {
      console.log(`Admin user already exists: ${adminEmail}`);
    }

    // Create sample parking slots if missing
    let createdCount = 0;
    for (const slotData of sampleSlots) {
      const exists = await ParkingSlot.findOne({ slotNumber: slotData.slotNumber });
      if (!exists) {
        await ParkingSlot.create(slotData);
        createdCount += 1;
      }
    }
    console.log(`Parking slots seeded: ${createdCount} new slot(s) added.`);

    // Ensure booking counter exists
    await Counter.findByIdAndUpdate(
      'bookingId',
      { $setOnInsert: { seq: 0 } },
      { upsert: true, new: true }
    );
    console.log('Booking ID counter ready.');

    await mongoose.connection.close();
    console.log('Seed completed successfully.');
    process.exit(0);
  } catch (error) {
    console.error('Seed Error:', error.message);
    process.exit(1);
  }
};

seedDatabase();
