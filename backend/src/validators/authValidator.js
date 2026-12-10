export const validateRegisterPayload = ({ name, email, password } = {}) => {
  if (!name || !email || !password) {
    return { valid: false, message: 'Name, email and password are required' };
  }

  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    return { valid: false, message: 'Invalid input format' };
  }

  if (password.length < 6) {
    return { valid: false, message: 'Password must be at least 6 characters' };
  }

  return { valid: true };
};

export const validateLoginPayload = ({ email, password } = {}) => {
  if (!email || !password) {
    return { valid: false, message: 'Email and password are required' };
  }

  return { valid: true };
};

export const validatePasswordChangePayload = ({ currentPassword, newPassword } = {}) => {
  if (!currentPassword || !newPassword) {
    return { valid: false, message: 'Current password and new password are required' };
  }

  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    return { valid: false, message: 'Invalid password format' };
  }

  if (newPassword.length < 6) {
    return { valid: false, message: 'New password must be at least 6 characters' };
  }

  if (newPassword === currentPassword) {
    return { valid: false, message: 'New password must be different from current password' };
  }

  return { valid: true };
};
