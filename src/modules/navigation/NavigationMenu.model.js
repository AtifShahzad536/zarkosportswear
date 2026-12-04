import mongoose from 'mongoose';

const NavItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    target: { type: String, enum: ['_self', '_blank'], default: '_self' },
    badge: { type: String, default: '' },
    icon: { type: String, default: '' },
    isVisible: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    children: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { _id: false },
);

const NavigationMenuSchema = new mongoose.Schema(
  {
    location: {
      type: String,
      required: true,
      unique: true,
      enum: ['header_main', 'header_sports', 'footer_company', 'footer_sports', 'footer_support', 'mobile'],
    },
    title: { type: String, required: true },
    items: { type: [NavItemSchema], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'navigation_menus' },
);

export const NavigationMenu =
  mongoose.models.NavigationMenu || mongoose.model('NavigationMenu', NavigationMenuSchema);
