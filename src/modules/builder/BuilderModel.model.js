import mongoose from 'mongoose';

const BuilderModelSchema = new mongoose.Schema(
  {
    category_id: { type: String, required: true, index: true },
    name: { type: String, required: true },
    model_url: { type: String, required: true },
    thumbnail: { type: String, default: '' },
    uv_view: { type: String, default: '' },
    flat_view: { type: String, default: '' },
    mapping: { type: mongoose.Schema.Types.Mixed, default: {} },
    layers_metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'buildermodels' },
);

export const BuilderModel = mongoose.models.BuilderModel || mongoose.model('BuilderModel', BuilderModelSchema);
