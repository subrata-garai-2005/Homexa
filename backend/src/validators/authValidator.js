export const PHONE_REGEX = /^\d{10}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const NAME_MIN_LENGTH = 2;
export const NAME_MAX_LENGTH = 50;
export const BIO_MAX_LENGTH = 500;
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 128;
export const AVATAR_URL_MAX_LENGTH = 2048;
export const AVATAR_DATA_URL_MAX_LENGTH = 1_400_000;
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const ALLOWED_THEMES = new Set(['dark', 'light']);

export const validatePhone = (value, { required = true } = {}) => {
  if (typeof value !== 'string') {
    return { valid: false, message: 'Phone number must be a string of exactly 10 digits (0-9 only, without +91).' };
  }
  if (value === '') {
    return required
      ? { valid: false, message: 'Please enter a valid 10-digit phone number (0-9 only, without +91).' }
      : { valid: true, value: '' };
  }
  if (!PHONE_REGEX.test(value)) {
    return { valid: false, message: 'Phone number must be exactly 10 digits (0-9 only, without +91 or spaces).' };
  }
  return { valid: true, value };
};

export const validateAvatarUrl = (value) => {
  if (typeof value !== 'string') {
    return { valid: false, message: 'Avatar URL must be a valid web URL.' };
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return { valid: true, value: '' };
  }
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    if (trimmed.length > AVATAR_DATA_URL_MAX_LENGTH) {
      return { valid: false, message: 'Avatar image data is too large.' };
    }
    return { valid: true, value: trimmed };
  }
  if (trimmed.length > AVATAR_URL_MAX_LENGTH) {
    return { valid: false, message: `Avatar URL cannot exceed ${AVATAR_URL_MAX_LENGTH} characters.` };
  }
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
      return { valid: false, message: 'Avatar URL must start with http:// or https://.' };
    }
    return { valid: true, value: trimmed };
  } catch {
    return { valid: false, message: 'Please enter a valid image URL starting with http:// or https://.' };
  }
};

export const validateRegisterPayload = ({ name, email, password, phone, role } = {}) => {
  if (!name || !email || !password) {
    return { valid: false, message: 'Name, email and password are required' };
  }

  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    return { valid: false, message: 'Invalid input format' };
  }

  const trimmedName = name.trim();
  if (trimmedName.length < NAME_MIN_LENGTH || trimmedName.length > NAME_MAX_LENGTH) {
    return { valid: false, message: `Name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters` };
  }

  if (!EMAIL_REGEX.test(email.trim())) {
    return { valid: false, message: 'Please provide a valid email address' };
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    return { valid: false, message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters` };
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return { valid: false, message: `Password cannot exceed ${PASSWORD_MAX_LENGTH} characters` };
  }

  if (phone !== undefined && phone !== null && phone !== '') {
    const phoneCheck = validatePhone(phone, { required: false });
    if (!phoneCheck.valid) return phoneCheck;
  }

  if (role !== undefined && role !== null && role !== '') {
    const normalizedRole = String(role).trim().toLowerCase();
    if (normalizedRole !== 'guest' && normalizedRole !== 'host') {
      return { valid: false, message: 'Signup role must be either guest or host.' };
    }
  }

  return { valid: true };
};

export const validateLoginPayload = ({ email, password } = {}) => {
  if (!email || !password) {
    return { valid: false, message: 'Email and password are required' };
  }

  return { valid: true };
};

export const validateProfileUpdatePayload = (payload = {}, existingPrefs = {}) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, message: 'Invalid profile update payload', errors: {} };
  }

  const errors = {};
  const updates = {};

  if (payload.name !== undefined) {
    if (typeof payload.name !== 'string') {
      errors.name = 'Full name must be text.';
    } else {
      const trimmedName = payload.name.trim();
      if (!trimmedName) {
        errors.name = 'Full name is required.';
      } else if (trimmedName.length < NAME_MIN_LENGTH) {
        errors.name = `Full name must be at least ${NAME_MIN_LENGTH} characters.`;
      } else if (trimmedName.length > NAME_MAX_LENGTH) {
        errors.name = `Full name cannot exceed ${NAME_MAX_LENGTH} characters.`;
      } else {
        updates.name = trimmedName;
      }
    }
  }

  if (payload.phone !== undefined) {
    const phoneCheck = validatePhone(payload.phone, { required: true });
    if (!phoneCheck.valid) {
      errors.phone = phoneCheck.message;
    } else {
      updates.phone = phoneCheck.value;
    }
  }

  if (payload.bio !== undefined) {
    if (typeof payload.bio !== 'string') {
      errors.bio = 'Bio must be text.';
    } else if (payload.bio.trim().length > BIO_MAX_LENGTH) {
      errors.bio = `Bio cannot exceed ${BIO_MAX_LENGTH} characters.`;
    } else {
      updates.bio = payload.bio.trim();
    }
  }

  if (payload.avatar !== undefined) {
    const avatarCheck = validateAvatarUrl(payload.avatar);
    if (!avatarCheck.valid) {
      errors.avatar = avatarCheck.message;
    } else {
      updates.avatar = avatarCheck.value;
    }
  }

  if (payload.notificationPrefs !== undefined) {
    if (
      !payload.notificationPrefs ||
      typeof payload.notificationPrefs !== 'object' ||
      Array.isArray(payload.notificationPrefs)
    ) {
      errors.notificationPrefs = 'Invalid notification preferences format.';
    } else {
      const nextPrefs = {
        emailBookings: existingPrefs?.emailBookings ?? true,
        securityAlerts: existingPrefs?.securityAlerts ?? true,
        marketing: existingPrefs?.marketing ?? false
      };
      for (const key of ['emailBookings', 'securityAlerts', 'marketing']) {
        if (payload.notificationPrefs[key] !== undefined) {
          if (typeof payload.notificationPrefs[key] !== 'boolean') {
            errors.notificationPrefs = 'Notification preference values must be true or false.';
            break;
          }
          nextPrefs[key] = payload.notificationPrefs[key];
        }
      }
      if (!errors.notificationPrefs) {
        updates.notificationPrefs = nextPrefs;
      }
    }
  }

  if (payload.theme !== undefined) {
    if (typeof payload.theme !== 'string' || !ALLOWED_THEMES.has(payload.theme)) {
      errors.theme = 'Theme must be either dark or light.';
    } else {
      updates.theme = payload.theme;
    }
  }

  const errorMessages = Object.values(errors);
  if (errorMessages.length > 0) {
    return { valid: false, message: errorMessages[0], errors };
  }

  return { valid: true, updates };
};

export const validatePasswordChangePayload = ({ currentPassword, newPassword, confirmPassword } = {}) => {
  if (!currentPassword || !newPassword) {
    return { valid: false, message: 'Current password and new password are required' };
  }

  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    return { valid: false, message: 'Invalid password format' };
  }

  if (confirmPassword !== undefined) {
    if (typeof confirmPassword !== 'string' || confirmPassword !== newPassword) {
      return { valid: false, message: 'New password and confirmation do not match' };
    }
  }

  if (newPassword.length < PASSWORD_MIN_LENGTH) {
    return { valid: false, message: `New password must be at least ${PASSWORD_MIN_LENGTH} characters` };
  }

  if (newPassword.length > PASSWORD_MAX_LENGTH) {
    return { valid: false, message: `New password cannot exceed ${PASSWORD_MAX_LENGTH} characters` };
  }

  if (newPassword === currentPassword) {
    return { valid: false, message: 'New password must be different from current password' };
  }

  return { valid: true };
};

export const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const BANK_ACCOUNT_REGEX = /^\d{9,18}$/;

export const validatePayoutDetailsPayload = (payload = {}, existing = {}) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, message: 'Invalid payout details payload' };
  }

  const method = String(payload.method || '').trim().toLowerCase();
  if (method !== 'upi' && method !== 'bank') {
    return { valid: false, message: 'Payout method must be either "upi" or "bank".' };
  }

  if (method === 'upi') {
    const upiId = String(payload.upiId || '').trim();
    if (!UPI_ID_REGEX.test(upiId)) {
      return { valid: false, message: 'Please enter a valid UPI ID (e.g. name@okaxis).' };
    }
    return {
      valid: true,
      payoutDetails: {
        method: 'upi',
        upiId,
        accountHolderName: String(payload.accountHolderName || existing?.accountHolderName || '').trim().slice(0, 80),
        bankName: '',
        accountNumberLast4: '',
        accountNumber: '',
        ifscCode: '',
        updatedAt: new Date()
      }
    };
  }

  const accountHolderName = String(payload.accountHolderName || '').trim();
  const bankName = String(payload.bankName || '').trim();
  const rawAccountNumber = String(payload.accountNumber || '').trim();
  const ifscCode = String(payload.ifscCode || '').trim().toUpperCase();

  if (accountHolderName.length < 2 || accountHolderName.length > 80) {
    return { valid: false, message: 'Account holder name must be between 2 and 80 characters.' };
  }
  if (bankName.length < 2 || bankName.length > 80) {
    return { valid: false, message: 'Bank name must be between 2 and 80 characters.' };
  }
  if (!IFSC_REGEX.test(ifscCode)) {
    return { valid: false, message: 'Please enter a valid 11-character IFSC code (e.g. HDFC0001234).' };
  }

  let accountNumberLast4 = existing?.accountNumberLast4 || '';
  let accountNumberToSave = existing?.accountNumber || '';
  if (rawAccountNumber) {
    if (!BANK_ACCOUNT_REGEX.test(rawAccountNumber)) {
      return { valid: false, message: 'Bank account number must be 9 to 18 digits.' };
    }
    accountNumberToSave = rawAccountNumber;
    accountNumberLast4 = rawAccountNumber.slice(-4);
  } else if (!accountNumberLast4) {
    return { valid: false, message: 'Please enter your bank account number.' };
  }

  return {
    valid: true,
    payoutDetails: {
      method: 'bank',
      accountHolderName,
      bankName,
      accountNumberLast4,
      accountNumber: accountNumberToSave,
      ifscCode,
      upiId: '',
      updatedAt: new Date()
    }
  };
};
