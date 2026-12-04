import { BuilderModel } from './BuilderModel.model.js';
import { BuilderPattern } from './BuilderPattern.model.js';
import { BuilderLogo } from './BuilderLogo.model.js';
import { asyncHandler, created, fail, ok } from '../../utils/apiResponse.js';
import { logActivity } from '../audit/audit.service.js';

export const getPublicBuilderBundle = asyncHandler(async (_req, res) => {
  const [models, patterns, logos] = await Promise.all([
    BuilderModel.find({ status: true }).sort({ createdAt: -1 }).lean(),
    BuilderPattern.find({ status: true }).sort({ createdAt: -1 }).lean(),
    BuilderLogo.find({ status: true }).sort({ createdAt: -1 }).lean(),
  ]);
  return ok(res, { models, patterns, logos });
});

export const listBuilderAssets = asyncHandler(async (_req, res) => {
  const [models, patterns, logos] = await Promise.all([
    BuilderModel.find({}).sort({ createdAt: -1 }).lean(),
    BuilderPattern.find({}).sort({ createdAt: -1 }).lean(),
    BuilderLogo.find({}).sort({ createdAt: -1 }).lean(),
  ]);
  return ok(res, { models, patterns, logos });
});

export const createBuilderModel = asyncHandler(async (req, res) => {
  const model = await BuilderModel.create({
    category_id: req.body?.category_id || 'football',
    name: req.body?.name || 'Custom 3D Model',
    model_url: req.body?.model_url,
    thumbnail: req.body?.thumbnail || '',
    uv_view: req.body?.uv_view || '',
    flat_view: req.body?.flat_view || '',
    mapping: req.body?.mapping || {},
    layers_metadata: req.body?.layers_metadata || {},
    status: req.body?.status !== false,
  });
  await logActivity({ req, action: 'create_builder_model', module: 'builder', targetId: model._id, targetLabel: model.name });
  return created(res, { model });
});

export const deleteBuilderModel = asyncHandler(async (req, res) => {
  const model = await BuilderModel.findByIdAndDelete(req.params.id);
  if (!model) return fail(res, 404, 'Builder model not found', 'NOT_FOUND');
  await logActivity({ req, action: 'delete_builder_model', module: 'builder', targetId: model._id, targetLabel: model.name });
  return ok(res, {}, 'Builder model deleted');
});

export const createBuilderPattern = asyncHandler(async (req, res) => {
  const pattern = await BuilderPattern.create({
    name: req.body?.name || 'Pattern',
    image_path: req.body?.image_path,
    status: req.body?.status !== false,
  });
  await logActivity({ req, action: 'create_builder_pattern', module: 'builder', targetId: pattern._id, targetLabel: pattern.name });
  return created(res, { pattern });
});

export const deleteBuilderPattern = asyncHandler(async (req, res) => {
  const pattern = await BuilderPattern.findByIdAndDelete(req.params.id);
  if (!pattern) return fail(res, 404, 'Builder pattern not found', 'NOT_FOUND');
  return ok(res, {}, 'Pattern deleted');
});

export const createBuilderLogo = asyncHandler(async (req, res) => {
  const logo = await BuilderLogo.create({
    name: req.body?.name || 'Logo',
    category: req.body?.category || 'MISC. LOGOS',
    image_path: req.body?.image_path,
    status: req.body?.status !== false,
  });
  return created(res, { logo });
});

export const deleteBuilderLogo = asyncHandler(async (req, res) => {
  const logo = await BuilderLogo.findByIdAndDelete(req.params.id);
  if (!logo) return fail(res, 404, 'Builder logo not found', 'NOT_FOUND');
  return ok(res, {}, 'Logo deleted');
});
