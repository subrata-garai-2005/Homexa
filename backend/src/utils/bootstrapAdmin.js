import User from '../models/User.js';
import { logger } from './logger.js';

/**
 * Safely creates or upgrades the initial admin account using environment variables.
 * Strictly no-op when ADMIN_EMAIL or ADMIN_PASSWORD is not set (no hardcoded credentials).
 */
export const bootstrapAdmin = async ({
  env = process.env,
  forcePasswordSync = env.ADMIN_SYNC_PASSWORD === 'true'
} = {}) => {
  const adminEmail = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = String(env.ADMIN_PASSWORD || '');
  const adminName = String(env.ADMIN_NAME || 'Platform Admin').trim() || 'Platform Admin';

  if (!adminEmail && !adminPassword) {
    return { status: 'skipped', reason: 'not_configured' };
  }
  if (!adminEmail || !/^\S+@\S+\.\S+$/.test(adminEmail)) {
    logger.warn('Skipping admin bootstrap: valid ADMIN_EMAIL is required');
    return { status: 'skipped', reason: 'invalid_email' };
  }
  if (!adminPassword || adminPassword.length < 8) {
    logger.warn('Skipping admin bootstrap: ADMIN_PASSWORD must be at least 8 characters');
    return { status: 'skipped', reason: 'weak_password' };
  }

  let user = await User.findOne({ email: adminEmail }).select('+password');
  if (!user) {
    user = await User.create({
      name: adminName,
      email: adminEmail,
      password: adminPassword, // Hashed by User pre-save hook (bcryptjs)
      role: 'admin',
      isHost: true,
      isBlocked: false,
      hostVerified: true
    });
    logger.info('Initial admin account created from environment', { email: user.email });
    return { status: 'created', email: user.email };
  }

  // Security: never auto-promote a pre-existing non-admin account or unblock an account
  // unless forcePasswordSync explicitly resets the password at the same time.
  if ((user.role !== 'admin' || user.isBlocked) && !forcePasswordSync) {
    logger.warn(
      'Skipping automatic admin promotion/unblock: existing account requires explicit ADMIN_SYNC_PASSWORD=true or seedAdmin.js',
      { email: user.email, role: user.role, isBlocked: Boolean(user.isBlocked) }
    );
    return { status: 'skipped', reason: 'existing_account_requires_password_sync', email: user.email };
  }

  let changed = false;
  if (user.role !== 'admin') {
    user.role = 'admin';
    changed = true;
  }
  if (!user.isHost) {
    user.isHost = true;
    changed = true;
  }
  if (user.isBlocked) {
    user.isBlocked = false;
    changed = true;
  }
  if (!user.hostVerified) {
    user.hostVerified = true;
    changed = true;
  }
  if (!user.name && adminName) {
    user.name = adminName;
    changed = true;
  }

  if (forcePasswordSync) {
    const alreadyMatches = typeof user.comparePassword === 'function'
      ? await user.comparePassword(adminPassword)
      : false;
    if (!alreadyMatches) {
      user.password = adminPassword; // Hashed by User pre-save hook (bcryptjs)
      changed = true;
    }
  }

  if (changed) {
    await user.save();
    logger.info('Admin account updated from environment', {
      email: user.email,
      passwordSynced: forcePasswordSync
    });
    return { status: 'updated', email: user.email };
  }

  return { status: 'unchanged', email: user.email };
};
