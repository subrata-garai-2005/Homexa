import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import dns from 'dns';
import User from './src/models/User.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });
dns.setServers(['1.1.1.1', '8.8.8.8']);

const seedAdmin = async () => {
  const mongoUri = (process.env.MONGO_URI || '').trim();
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  const adminName = (process.env.ADMIN_NAME || 'Platform Admin').trim();

  if (!mongoUri) {
    console.error('❌ MONGO_URI is missing in backend/.env');
    process.exit(1);
  }
  if (!adminEmail || !/^\S+@\S+\.\S+$/.test(adminEmail)) {
    console.error('❌ Valid ADMIN_EMAIL is required in backend/.env');
    process.exit(1);
  }
  if (!adminPassword || adminPassword.length < 8) {
    console.error('❌ ADMIN_PASSWORD (minimum 8 characters) is required in backend/.env');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('✅ MongoDB connected for admin seeding');

    let admin = await User.findOne({ email: adminEmail });
    if (admin) {
      admin.role = 'admin';
      admin.isHost = true;
      admin.isBlocked = false;
      admin.password = adminPassword; // Hashed by User pre-save hook (bcryptjs)
      if (!admin.name) admin.name = adminName;
      await admin.save();
      console.log(`🛡️ Updated existing account to admin: ${admin.email}`);
    } else {
      admin = await User.create({
        name: adminName,
        email: adminEmail,
        password: adminPassword, // Hashed by User pre-save hook (bcryptjs)
        role: 'admin',
        isHost: true,
        isBlocked: false,
        hostVerified: true
      });
      console.log(`🛡️ Created initial admin account: ${admin.email}`);
    }
  } catch (error) {
    console.error('❌ Failed to seed admin user:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
};

seedAdmin();
