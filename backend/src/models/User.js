import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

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
    accountNumber: { type: String, trim: true, maxlength: 24, default: '', select: false },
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
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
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
