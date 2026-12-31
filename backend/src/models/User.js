import crypto from 'crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const encryptAccountNumber = (plaintext) => {
  const raw = String(plaintext || '').trim();
  if (!raw || raw.startsWith('enc:v1:')) return raw;
  const secret = String(process.env.PAYOUT_ENCRYPTION_KEY || process.env.JWT_SECRET || '').trim();
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('PAYOUT_ENCRYPTION_KEY or JWT_SECRET is required to encrypt bank account numbers');
    }
    return raw;
  }
  const key = crypto.createHash('sha256').update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(raw, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
};

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: [50, 'Name cannot exceed 50 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false
  },
  avatar: {
    type: String,
    default: ''
  },
  avatarFileId: {
    type: String,
    default: '',
    select: false
  },
  role: {
    type: String,
    enum: ['guest', 'host', 'admin'],
    default: 'guest'
  },
  phone: {
    type: String,
    default: ''
  },
  bio: {
    type: String,
    maxlength: [500, 'Bio cannot exceed 500 characters'],
    default: ''
  },
  isHost: {
    type: Boolean,
    default: false
  },
  isBlocked: {
    type: Boolean,
    default: false
  },
  tokenVersion: {
    type: Number,
    default: 0
  },
  hostVerified: {
    type: Boolean,
    default: false
  },
  hostVerifiedAt: {
    type: Date,
    default: null
  },
  hostVerifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  payoutDetails: {
    method: { type: String, enum: ['bank', 'upi', ''], default: '' },
    accountHolderName: { type: String, trim: true, maxlength: 80, default: '' },
    bankName: { type: String, trim: true, maxlength: 80, default: '' },
    accountNumberLast4: { type: String, trim: true, maxlength: 4, default: '' },
    accountNumber: { type: String, trim: true, maxlength: 256, default: '', select: false },
    ifscCode: { type: String, trim: true, uppercase: true, maxlength: 11, default: '' },
    upiId: { type: String, trim: true, maxlength: 80, default: '' },
    updatedAt: { type: Date, default: null }
  },
  notificationPrefs: {
    emailBookings: { type: Boolean, default: true },
    securityAlerts: { type: Boolean, default: true },
    marketing: { type: Boolean, default: false }
  },
  theme: {
    type: String,
    enum: ['dark', 'light', ''],
    default: ''
  },
  wishlist: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Property'
  }]
}, {
  timestamps: true
});

userSchema.pre('save', async function(next) {
  try {
    if (this.isModified('payoutDetails.accountNumber') && this.payoutDetails?.accountNumber) {
      this.payoutDetails.accountNumber = encryptAccountNumber(this.payoutDetails.accountNumber);
    }
    if (!this.isModified('password')) return next();
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

const User = mongoose.model('User', userSchema);
export default User;
