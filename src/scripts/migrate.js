import { connectDB, disconnectDB } from '../config/db.js';
import { slugify } from '../utils/slugify.js';
import { User } from '../modules/users/User.model.js';
import { Role } from '../modules/users/Role.model.js';
import { Permission } from '../modules/users/Permission.model.js';
import { Category } from '../modules/categories/Category.model.js';
import { Product } from '../modules/products/Product.model.js';
import { Blog } from '../modules/blogs/Blog.model.js';
import { BlogCategory } from '../modules/blogs/BlogCategory.model.js';
import { Page } from '../modules/pages/Page.model.js';
import { PageSection } from '../modules/pages/PageSection.model.js';
import { NavigationMenu } from '../modules/navigation/NavigationMenu.model.js';
import { WebsiteSetting } from '../modules/settings/WebsiteSetting.model.js';
import { SocialLink } from '../modules/social/SocialLink.model.js';
import {
  DEFAULT_NAVIGATION_MENUS,
  DEFAULT_PAGES_AND_SECTIONS,
  DEFAULT_PERMISSIONS,
  DEFAULT_ROLES,
  DEFAULT_SOCIAL_LINKS,
} from './cmsDefaults.js';

/**
 * Non-destructive, additive, idempotent database migration script.
 * Safe to run repeatedly on live DB; never drops collections or deletes records.
 */
export async function runMigrations({ closeOnFinish = false } = {}) {
  await connectDB();
  console.log('[Migrate] Starting non-destructive additive migrations...');

  // 1. Seed RBAC permissions (idempotent upsert by key)
  for (const perm of DEFAULT_PERMISSIONS) {
    await Permission.updateOne({ key: perm.key }, { $setOnInsert: perm }, { upsert: true });
  }
  console.log(`[Migrate] Permissions synced (${DEFAULT_PERMISSIONS.length})`);

  // 2. Seed RBAC roles (idempotent upsert by slug)
  for (const role of DEFAULT_ROLES) {
    await Role.updateOne({ slug: role.slug }, { $setOnInsert: role }, { upsert: true });
  }
  const adminRoleDoc = await Role.findOne({ slug: 'admin' }).lean();
  console.log(`[Migrate] Roles synced (${DEFAULT_ROLES.length})`);

  // 3. Backfill non-destructive user fields without altering passwordHash or role
  const usersWithoutName = await User.find({ $or: [{ name: { $exists: false } }, { roleId: null }] });
  for (const u of usersWithoutName) {
    const patch = {};
    if (!u.name) patch.name = u.email.split('@')[0] || 'ZARKO Admin';
    if (!u.status) patch.status = 'active';
    if (!u.roleId && adminRoleDoc) patch.roleId = adminRoleDoc._id;
    if (Object.keys(patch).length) {
      await User.updateOne({ _id: u._id }, { $set: patch });
    }
  }
  console.log(`[Migrate] Verified ${await User.countDocuments()} existing users`);

  // 4. Add additive defaults to existing categories & sync normalized products
  const categories = await Category.find({}).lean();
  let syncedProducts = 0;

  for (let i = 0; i < categories.length; i += 1) {
    const cat = categories[i];
    const catPatch = {};
    if (!cat.status) catPatch.status = 'published';
    if (cat.sortOrder === undefined) catPatch.sortOrder = i + 1;
    if (cat.isFeatured === undefined) catPatch.isFeatured = true;
    if (!cat.seo?.metaTitle) {
      catPatch.seo = {
        metaTitle: `${cat.name} | Custom Team Uniforms — ZARKO Sportswear`,
        metaDescription: cat.featured?.description || `Factory-direct custom ${cat.name.toLowerCase()} uniforms made in Sialkot.`,
        metaKeywords: `${cat.name}, custom ${cat.name} uniforms, zarko sportswear`,
        ogImage: cat.featured?.image || '',
        canonicalUrl: `/${cat.slug}`,
        robots: 'index, follow',
      };
    }
    if (Object.keys(catPatch).length) {
      await Category.updateOne({ _id: cat._id }, { $set: catPatch });
    }

    const embeddedProducts = Array.isArray(cat.products) ? cat.products : [];
    for (let pIdx = 0; pIdx < embeddedProducts.length; pIdx += 1) {
      const item = embeddedProducts[pIdx];
      if (!item || !item.name) continue;
      const legacyId = String(item.id || `${cat.slug}-${pIdx + 1}`);
      const baseSlug = slugify(`${cat.slug}-${item.name}-${legacyId}`) || slugify(`${cat.slug}-${pIdx + 1}`);
      await Product.updateOne(
        { categorySlug: cat.slug, legacyId },
        {
          $setOnInsert: {
            categoryId: cat._id,
            categorySlug: cat.slug,
            legacyId,
            sku: `ZK-${cat.slug.replace(/[^a-z]/gi, '').slice(0, 4).toUpperCase()}-${String(pIdx + 1).padStart(3, '0')}`,
            name: item.name,
            slug: baseSlug,
            shortDescription: item.description ? item.description.slice(0, 220) : '',
            description: item.description || '',
            primaryImage: item.image || '',
            gallery: item.image ? [item.image] : [],
            isFeatured: pIdx < 2,
            status: 'published',
            sortOrder: pIdx + 1,
          },
        },
        { upsert: true },
      );
      syncedProducts += 1;
    }
  }
  console.log(`[Migrate] Categories verified (${categories.length}), normalized products upserted/verified (${syncedProducts})`);

  // 5. Ensure existing blogs have additive status/publishedAt fields without overwriting content
  await Blog.updateMany(
    { status: { $exists: false } },
    { $set: { status: 'published', readTimeMinutes: 4 } },
  );
  const defaultBlogCats = [
    { name: 'Manufacturing & Gear', slug: 'manufacturing-gear', description: 'Cut-and-sew, sublimation, and fabric technical notes' },
    { name: 'Procurement & Sizing', slug: 'procurement-sizing', description: 'Ordering guides for athletic directors and coaches' },
    { name: 'Team Spotlights', slug: 'team-spotlights', description: 'Custom uniform launches and club case studies' },
  ];
  for (const bc of defaultBlogCats) {
    await BlogCategory.updateOne({ slug: bc.slug }, { $setOnInsert: bc }, { upsert: true });
  }

  // 6. Seed global website settings singleton if absent
  await WebsiteSetting.updateOne(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { upsert: true },
  );

  // 7. Seed default navigation menus if absent, and fix legacy broken slugs cleanly
  for (const menu of DEFAULT_NAVIGATION_MENUS) {
    await NavigationMenu.updateOne(
      { location: menu.location },
      { $setOnInsert: menu },
      { upsert: true },
    );
  }
  await NavigationMenu.updateMany(
    { 'items.url': '/custom-wrestling-uniforms' },
    { $set: { 'items.$[el].url': '/custom-wrestling-singlets' } },
    { arrayFilters: [{ 'el.url': '/custom-wrestling-uniforms' }] },
  );
  await NavigationMenu.updateMany(
    { 'items.url': '/terms-conditions' },
    { $set: { 'items.$[el].url': '/terms' } },
    { arrayFilters: [{ 'el.url': '/terms-conditions' }] },
  );

  // 8. Seed social links only if empty
  if ((await SocialLink.countDocuments()) === 0) {
    await SocialLink.insertMany(DEFAULT_SOCIAL_LINKS);
  }

  // 9. Seed CMS pages & sections cleanly via upsert without clobbering existing edits
  for (const pageDef of DEFAULT_PAGES_AND_SECTIONS) {
    const existingPage = await Page.findOne({ slug: pageDef.slug });
    let pageDoc = existingPage;
    if (!pageDoc) {
      pageDoc = await Page.create({
        title: pageDef.title,
        slug: pageDef.slug,
        template: pageDef.template,
        status: pageDef.status,
        publishedAt: new Date(),
        isSystemPage: pageDef.isSystemPage,
        seo: pageDef.seo,
      });
    }
    if (Array.isArray(pageDef.sections) && pageDef.sections.length) {
      for (const sec of pageDef.sections) {
        await PageSection.updateOne(
          { pageId: pageDoc._id, sectionKey: sec.sectionKey },
          {
            $setOnInsert: {
              ...sec,
              pageId: pageDoc._id,
              pageSlug: pageDoc.slug,
              status: 'published',
              isVisible: true,
            },
          },
          { upsert: true },
        );
      }
    }
  }

  console.log('[Migrate] All additive CMS migrations completed safely.');

  if (closeOnFinish) {
    await disconnectDB();
  }
}

// Run when invoked directly via CLI
const isCli = process.argv[1] && process.argv[1].endsWith('migrate.js');
if (isCli) {
  runMigrations({ closeOnFinish: true }).catch((err) => {
    console.error('[Migrate] Error:', err);
    process.exit(1);
  });
}
