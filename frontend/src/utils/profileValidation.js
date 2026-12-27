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

export const sanitizePhoneInput = (raw = '') =>
  String(raw ?? '').replace(/\D/g, '').slice(0, 10);

export const validateName = (value) => {
  if (typeof value !== 'string') return 'Full name must be text.';
  const trimmed = value.trim();
  if (!trimmed) return 'Full name is required.';
  if (trimmed.length < NAME_MIN_LENGTH) return `Full name must be at least ${NAME_MIN_LENGTH} characters.`;
  if (trimmed.length > NAME_MAX_LENGTH) return `Full name cannot exceed ${NAME_MAX_LENGTH} characters.`;
  return '';
};

export const validateEmail = (value) => {
  if (typeof value !== 'string') return 'Please provide a valid email address.';
  const trimmed = value.trim();
  if (!trimmed || !EMAIL_REGEX.test(trimmed)) return 'Please provide a valid email address.';
  return '';
};

export const validatePhone = (value, { required = true } = {}) => {
  if (typeof value !== 'string') {
    return 'Phone number must be exactly 10 digits (0-9 only, without +91).';
  }
  if (value === '') {
    return required ? 'Please enter a valid 10-digit phone number (0-9 only, without +91).' : '';
  }
  if (!PHONE_REGEX.test(value)) {
    return 'Phone number must be exactly 10 digits (0-9 only, without +91 or spaces).';
  }
  return '';
};

export const validateAvatarUrl = (value) => {
  if (typeof value !== 'string') return 'Avatar URL must be a valid web URL.';
  const trimmed = value.trim();
  if (trimmed === '') return '';
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed.length > AVATAR_DATA_URL_MAX_LENGTH ? 'Avatar image data is too large.' : '';
  }
  if (trimmed.length > AVATAR_URL_MAX_LENGTH) {
    return `Avatar URL cannot exceed ${AVATAR_URL_MAX_LENGTH} characters.`;
  }
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
      return 'Avatar URL must start with http:// or https://.';
    }
    return '';
  } catch {
    return 'Please enter a valid image URL starting with http:// or https://.';
  }
};

export const validateBio = (value) => {
  if (typeof value !== 'string') return 'Bio must be text.';
  if (value.trim().length > BIO_MAX_LENGTH) {
    return `Bio cannot exceed ${BIO_MAX_LENGTH} characters.`;
  }
  return '';
};

export const validateProfileForm = ({ name = '', phone = '', bio = '', avatar = '' } = {}) => {
  const errors = {};
  const nameErr = validateName(name);
  const phoneErr = validatePhone(phone, { required: true });
  const bioErr = validateBio(bio);
  const avatarErr = validateAvatarUrl(avatar);

  if (nameErr) errors.name = nameErr;
  if (phoneErr) errors.phone = phoneErr;
  if (bioErr) errors.bio = bioErr;
  if (avatarErr) errors.avatar = avatarErr;

  return errors;
};

export const validatePasswordForm = ({
  currentPassword = '',
  newPassword = '',
  confirmPassword = ''
} = {}) => {
  const errors = {};

  if (!currentPassword) {
    errors.currentPassword = 'Current password is required.';
  }

  if (!newPassword) {
    errors.newPassword = 'New password is required.';
  } else if (newPassword.length < PASSWORD_MIN_LENGTH) {
    errors.newPassword = `New password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  } else if (newPassword.length > PASSWORD_MAX_LENGTH) {
    errors.newPassword = `New password cannot exceed ${PASSWORD_MAX_LENGTH} characters.`;
  } else if (currentPassword && newPassword === currentPassword) {
    errors.newPassword = 'New password must be different from current password.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your new password.';
  } else if (newPassword && confirmPassword !== newPassword) {
    errors.confirmPassword = 'New passwords do not match.';
  }

  return errors;
};
