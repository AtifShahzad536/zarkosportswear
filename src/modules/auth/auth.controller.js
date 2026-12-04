import crypto from 'crypto';
import { User } from '../users/User.model.js';
import {
  hashPassword,
  resolveUserPermissions,
  signToken,
  verifyPassword,
} from '../../middleware/auth.js';
import { sendMail } from '../../config/mail.js';
import { config } from '../../config/env.js';
import { asyncHandler, ok, fail } from '../../utils/apiResponse.js';
import { logActivity } from '../audit/audit.service.js';

export const login = asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    return fail(res, 400, 'Email and password are required', 'VALIDATION_ERROR');
  }

  const user = await User.findOne({ email, deletedAt: null });
  if (!user) {
    return fail(res, 401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (user.status === 'suspended') {
    return fail(res, 403, 'Account is suspended. Contact a Super Admin.', 'ACCOUNT_SUSPENDED');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return fail(res, 401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  user.lastLoginAt = new Date();
  user.lastLoginIp = req.ip || '';
  await user.save();

  const permissions = await resolveUserPermissions(user);
  const token = signToken({ id: String(user._id), email: user.email, role: user.role });

  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  await logActivity({
    req,
    user: { id: user._id, email: user.email, role: user.role },
    action: 'login',
    module: 'auth',
    targetId: user._id,
    targetLabel: user.email,
  });

  // Top-level token/role/email preserved for existing frontend compatibility
  return res.json({
    ok: true,
    success: true,
    token,
    role: user.role,
    email: user.email,
    name: user.name || user.email,
    permissions,
    user: {
      id: String(user._id),
      name: user.name || user.email,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatarUrl || '',
      permissions,
    },
  });
});

export const me = asyncHandler(async (req, res) => {
  return ok(res, { user: req.user }, 'Authenticated user');
});

export const logout = asyncHandler(async (req, res) => {
  res.clearCookie('token');
  if (req.user) {
    await logActivity({
      req,
      action: 'logout',
      module: 'auth',
      targetId: req.user.id,
      targetLabel: req.user.email,
    });
  }
  return ok(res, {}, 'Signed out cleanly');
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return fail(res, 404, 'User not found', 'NOT_FOUND');

  if (req.body.name !== undefined) user.name = String(req.body.name).trim();
  if (req.body.avatarUrl !== undefined) user.avatarUrl = String(req.body.avatarUrl).trim();

  if (req.body.newPassword) {
    if (!req.body.currentPassword) {
      return fail(res, 400, 'Current password is required to change password', 'VALIDATION_ERROR');
    }
    const matches = await verifyPassword(req.body.currentPassword, user.passwordHash);
    if (!matches) {
      return fail(res, 400, 'Current password is incorrect', 'INVALID_CREDENTIALS');
    }
    user.passwordHash = await hashPassword(req.body.newPassword);
  }

  await user.save();
  await logActivity({ req, action: 'update_profile', module: 'auth', targetId: user._id, targetLabel: user.email });
  return ok(
    res,
    {
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        avatarUrl: user.avatarUrl,
      },
    },
    'Profile updated',
  );
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email) return fail(res, 400, 'Email is required', 'VALIDATION_ERROR');

  const user = await User.findOne({ email, deletedAt: null });
  if (user) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetTokenHash = tokenHash;
    user.resetTokenExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const resetUrl = `${config.frontendUrl}/admin/login?resetToken=${rawToken}`;
    await sendMail({
      to: user.email,
      subject: 'ZARKO Admin Password Reset',
      text: `Reset your ZARKO Admin password within 1 hour: ${resetUrl}`,
      html: `<p>Use the link below within 1 hour to reset your ZARKO Admin password:</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
    });
  }

  return ok(res, {}, 'If an account matches that email, reset instructions have been sent.');
});

export const resetPassword = asyncHandler(async (req, res) => {
  const token = String(req.body?.token || '').trim();
  const password = String(req.body?.password || '');
  if (!token || password.length < 8) {
    return fail(res, 400, 'Valid reset token and password (min 8 chars) required', 'VALIDATION_ERROR');
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({
    resetTokenHash: tokenHash,
    resetTokenExpiresAt: { $gt: new Date() },
    deletedAt: null,
  });

  if (!user) {
    return fail(res, 400, 'Reset token is invalid or expired', 'INVALID_TOKEN');
  }

  user.passwordHash = await hashPassword(password);
  user.resetTokenHash = '';
  user.resetTokenExpiresAt = null;
  await user.save();

  await logActivity({
    req,
    user: { id: user._id, email: user.email, role: user.role },
    action: 'reset_password',
    module: 'auth',
    targetId: user._id,
    targetLabel: user.email,
  });

  return ok(res, {}, 'Password has been reset successfully');
});
