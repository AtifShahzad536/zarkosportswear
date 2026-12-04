import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { config } from '../config/env.js';
import { User } from '../modules/users/User.model.js';
import { Role } from '../modules/users/Role.model.js';

export function signToken(payload) {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
}

export function extractToken(req) {
  const header = req.headers.authorization || req.headers.Authorization;
  if (header && typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const cookie = req.headers.cookie || '';
  const match = cookie.match(/(?:^|; )token=([^;]+)/);
  if (match) return decodeURIComponent(match[1]);
  return null;
}

/**
 * Hashes new passwords using bcryptjs.
 */
export async function hashPassword(password) {
  return bcrypt.hash(String(password), 12);
}

/**
 * Verifies both legacy PBKDF2 (`salt:hash` with 10000/32/sha256) and bcryptjs hashes.
 */
export async function verifyPassword(password, storedHash) {
  if (!storedHash || !password) return false;
  const hashStr = String(storedHash);

  if (hashStr.startsWith('$2a$') || hashStr.startsWith('$2b$') || hashStr.startsWith('$2y$')) {
    return bcrypt.compare(String(password), hashStr);
  }

  const [salt, hash] = hashStr.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.pbkdf2Sync(String(password), salt, 10000, 32, 'sha256').toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(derived, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Resolves effective permissions for a user based on role + assigned Role document + custom overrides.
 */
export async function resolveUserPermissions(user) {
  if (!user) return [];
  if (user.role === 'super_admin' || user.role === 'admin') {
    return ['*'];
  }
  const perms = new Set(Array.isArray(user.customPermissions) ? user.customPermissions : []);
  let roleDoc = null;
  if (user.roleId) {
    roleDoc = await Role.findById(user.roleId).lean();
  } else if (user.role) {
    roleDoc = await Role.findOne({ slug: user.role }).lean();
  }
  if (roleDoc && Array.isArray(roleDoc.permissions)) {
    roleDoc.permissions.forEach((p) => perms.add(p));
  }
  return Array.from(perms);
}

/**
 * Verifies JWT, loads fresh user record & RBAC permissions, and attaches req.user.
 */
export async function requireAuth(req, res, next) {
  try {
    const tok = extractToken(req);
    const decoded = tok ? verifyToken(tok) : null;
    if (!decoded || !decoded.id) {
      return res.status(401).json({ ok: false, success: false, error: 'Unauthorized', code: 'UNAUTHORIZED' });
    }

    const user = await User.findOne({ _id: decoded.id, deletedAt: null }).lean();
    if (!user || user.status === 'suspended') {
      return res.status(401).json({ ok: false, success: false, error: 'Account inactive or suspended', code: 'UNAUTHORIZED' });
    }

    const permissions = await resolveUserPermissions(user);
    req.user = {
      id: String(user._id),
      _id: user._id,
      name: user.name || user.email,
      email: user.email,
      role: user.role,
      roleId: user.roleId,
      avatarUrl: user.avatarUrl || '',
      permissions,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Legacy compatibility alias ensuring callers using requireAdmin continue to function.
 */
export const requireAdmin = requireAuth;

/**
 * Checks whether the authenticated user holds ANY of the listed RBAC permissions.
 */
export function requirePermission(...requiredKeys) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ ok: false, success: false, error: 'Unauthorized', code: 'UNAUTHORIZED' });
    }
    const userPerms = req.user.permissions || [];
    if (userPerms.includes('*')) {
      return next();
    }
    const allowed = requiredKeys.some((key) => userPerms.includes(key));
    if (!allowed) {
      return res.status(403).json({
        ok: false,
        success: false,
        error: `Missing required permission: ${requiredKeys.join(' or ')}`,
        code: 'FORBIDDEN',
      });
    }
    return next();
  };
}
