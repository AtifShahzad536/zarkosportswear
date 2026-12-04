import { User } from './User.model.js';
import { Role } from './Role.model.js';
import { Permission } from './Permission.model.js';
import { hashPassword } from '../../middleware/auth.js';
import { asyncHandler, created, fail, ok } from '../../utils/apiResponse.js';
import { slugify } from '../../utils/slugify.js';
import { logActivity } from '../audit/audit.service.js';

export const listUsers = asyncHandler(async (req, res) => {
  const users = await User.find({ deletedAt: null })
    .select('-passwordHash -resetTokenHash -resetTokenExpiresAt')
    .sort({ createdAt: -1 })
    .lean();
  return ok(res, { users });
});

export const createUser = asyncHandler(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const role = String(req.body?.role || 'editor');
  const name = String(req.body?.name || email.split('@')[0] || 'Team Member').trim();

  if (!email || password.length < 8) {
    return fail(res, 400, 'Valid email and password (min 8 characters) are required', 'VALIDATION_ERROR');
  }

  const exists = await User.findOne({ email });
  if (exists && !exists.deletedAt) {
    return fail(res, 409, 'A user with this email already exists', 'DUPLICATE_KEY');
  }

  const roleDoc = await Role.findOne({ slug: role }).lean();
  const passwordHash = await hashPassword(password);

  const user = exists
    ? await User.findByIdAndUpdate(
        exists._id,
        {
          name,
          role,
          roleId: roleDoc?._id || null,
          passwordHash,
          customPermissions: req.body?.customPermissions || [],
          status: 'active',
          deletedAt: null,
        },
        { new: true },
      ).select('-passwordHash')
    : await User.create({
        name,
        email,
        passwordHash,
        role,
        roleId: roleDoc?._id || null,
        customPermissions: req.body?.customPermissions || [],
        status: 'active',
      });

  await logActivity({ req, action: 'create', module: 'users', targetId: user._id, targetLabel: user.email });
  return created(res, {
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      customPermissions: user.customPermissions,
    },
  });
});

export const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, deletedAt: null });
  if (!user) return fail(res, 404, 'User not found', 'NOT_FOUND');

  const patch = {};
  if (req.body.name !== undefined) patch.name = String(req.body.name).trim();
  if (req.body.role !== undefined) {
    patch.role = req.body.role;
    const roleDoc = await Role.findOne({ slug: req.body.role }).lean();
    patch.roleId = roleDoc?._id || null;
  }
  if (req.body.status !== undefined) patch.status = req.body.status;
  if (Array.isArray(req.body.customPermissions)) patch.customPermissions = req.body.customPermissions;
  if (req.body.password) patch.passwordHash = await hashPassword(req.body.password);

  const updated = await User.findByIdAndUpdate(user._id, { $set: patch }, { new: true })
    .select('-passwordHash -resetTokenHash -resetTokenExpiresAt')
    .lean();

  await logActivity({ req, action: 'update', module: 'users', targetId: user._id, targetLabel: user.email });
  return ok(res, { user: updated }, 'User updated');
});

export const deleteUser = asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user.id)) {
    return fail(res, 400, 'You cannot delete your own active account', 'VALIDATION_ERROR');
  }
  const user = await User.findById(req.params.id);
  if (!user || user.deletedAt) return fail(res, 404, 'User not found', 'NOT_FOUND');

  user.deletedAt = new Date();
  user.status = 'suspended';
  await user.save();

  await logActivity({ req, action: 'delete', module: 'users', targetId: user._id, targetLabel: user.email });
  return ok(res, {}, 'User deactivated and removed cleanly');
});

export const listRolesAndPermissions = asyncHandler(async (_req, res) => {
  const [roles, permissions] = await Promise.all([
    Role.find({}).sort({ isSystem: -1, name: 1 }).lean(),
    Permission.find({}).sort({ module: 1, key: 1 }).lean(),
  ]);
  return ok(res, { roles, permissions });
});

export const upsertRole = asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const slug = req.body?.slug ? slugify(req.body.slug) : slugify(name);
  if (!name || !slug) return fail(res, 400, 'Role name is required', 'VALIDATION_ERROR');

  const role = await Role.findOneAndUpdate(
    { slug },
    {
      name,
      slug,
      description: String(req.body?.description || ''),
      permissions: Array.isArray(req.body?.permissions) ? req.body.permissions : [],
    },
    { new: true, upsert: true },
  );

  await logActivity({ req, action: 'upsert_role', module: 'users', targetId: role._id, targetLabel: role.name });
  return ok(res, { role }, 'Role saved');
});
