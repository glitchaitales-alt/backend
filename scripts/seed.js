import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import Admin from '../models/Admin.js';
import Table from '../models/Table.js';
import MenuItem from '../models/MenuItem.js';
import Settings, { SETTINGS_KEYS } from '../models/Settings.js';
import { buildTableQrUrl } from '../utils/helpers.js';
import { TABLE_SESSION_STATUS } from '../config/constants.js';

dotenv.config();

const seedMenuItems = [
  { name: 'Masala Dosa', description: 'Crispy dosa with spiced potato filling', price: 120, category: 'South Indian', isVeg: true },
  { name: 'Idli Sambar', description: 'Steamed rice cakes with sambar', price: 80, category: 'South Indian', isVeg: true },
  { name: 'Filter Coffee', description: 'Traditional South Indian coffee', price: 60, category: 'Beverages', isVeg: true },
  { name: 'Paneer Butter Masala', description: 'Creamy tomato gravy with paneer', price: 260, category: 'Main Course', isVeg: true },
  { name: 'Veg Biryani', description: 'Fragrant basmati rice with vegetables', price: 220, category: 'Main Course', isVeg: true },
  { name: 'Chicken Biryani', description: 'Hyderabadi style chicken biryani', price: 320, category: 'Main Course', isVeg: false },
  { name: 'Grilled Chicken', description: 'Herb marinated grilled chicken', price: 380, category: 'Main Course', isVeg: false },
  { name: 'Chocolate Brownie', description: 'Warm brownie with ice cream', price: 150, category: 'Desserts', isVeg: true },
  { name: 'Fresh Lime Soda', description: 'Refreshing lime soda', price: 70, category: 'Beverages', isVeg: true },
  { name: 'Mango Lassi', description: 'Sweet mango yogurt drink', price: 90, category: 'Beverages', isVeg: true },
];

async function seed() {
  await connectDB();

  const adminExists = await Admin.findOne({ username: process.env.DEFAULT_ADMIN_USERNAME || 'admin' });
  if (!adminExists) {
    const hash = await bcrypt.hash(process.env.DEFAULT_ADMIN_PASSWORD || 'admin123', 12);
    await Admin.create({
      username: process.env.DEFAULT_ADMIN_USERNAME || 'admin',
      passwordHash: hash,
    });
    console.log('Admin user created');
  }

  const tableCount = await Table.countDocuments();
  if (tableCount === 0) {
    for (let i = 1; i <= 10; i++) {
      await Table.create({
        tableNumber: i,
        qrCodeData: buildTableQrUrl(i),
        currentSession: { status: TABLE_SESSION_STATUS.ACTIVE, openedAt: new Date() },
      });
    }
    console.log('10 tables created with QR data');
  }

  const itemCount = await MenuItem.countDocuments();
  if (itemCount === 0) {
    await MenuItem.insertMany(seedMenuItems);
    console.log(`${seedMenuItems.length} menu items seeded`);
  }

  const settingsExist = await Settings.findOne({ key: SETTINGS_KEYS.ONLINE_PAYMENT_ENABLED });
  if (!settingsExist) {
    await Settings.insertMany([
      { key: SETTINGS_KEYS.ONLINE_PAYMENT_ENABLED, value: false },
      { key: SETTINGS_KEYS.CAFE_NAME, value: process.env.CAFE_NAME || 'Glitch Cafe' },
      { key: SETTINGS_KEYS.CAFE_LOGO_URL, value: process.env.CAFE_LOGO_URL || '' },
    ]);
    console.log('Default settings created');
  }

  console.log('Seed completed successfully');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
