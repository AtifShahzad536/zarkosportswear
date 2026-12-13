import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { Product } from '../modules/products/Product.model.js';
import { Category } from '../modules/categories/Category.model.js';
import { WebsiteSetting } from '../modules/settings/WebsiteSetting.model.js';
import { Page } from '../modules/pages/Page.model.js';
import { PageSection } from '../modules/pages/PageSection.model.js';
import { Blog } from '../modules/blogs/Blog.model.js';
import { DEFAULT_PAGES_AND_SECTIONS } from './cmsDefaults.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const TIER_BOUNDS = [
  { minQty: 1, maxQty: 20 },
  { minQty: 21, maxQty: 50 },
  { minQty: 51, maxQty: 100 },
  { minQty: 101, maxQty: 200 },
  { minQty: 201, maxQty: 500 },
  { minQty: 501, maxQty: 1000 },
];

const isApply = process.argv.includes('--apply');

async function run() {
  const catalogPath = path.resolve(__dirname, '../../../zarkowear/src/data/catalog-products.data.json');
  if (!fs.existsSync(catalogPath)) {
    throw new Error(`Catalog JSON not found at ${catalogPath}`);
  }
  const catalogProducts = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set in backend/.env');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`Connected to MongoDB (mode=${isApply ? 'APPLY' : 'DRY-RUN'})`);

  const catalogByKey = new Map();
  for (const item of catalogProducts) {
    const sport = String(item.sport || '').toLowerCase();
    const nameKey = String(item.name || '').toLowerCase().trim();
    catalogByKey.set(`${sport}::${nameKey}`, item);
    if (item.slug) catalogByKey.set(String(item.slug).toLowerCase(), item);
    if (item.id) catalogByKey.set(`${sport}::${String(item.id).toLowerCase()}`, item);
  }

  const dbProducts = await Product.find({ deletedAt: null });
  let matchedCount = 0;
  let updatedCount = 0;
  let quoteOnlyUpdated = 0;

  for (const prod of dbProducts) {
    const sport = String(prod.categorySlug || '').toLowerCase();
    const nameKey = String(prod.name || '').toLowerCase().trim();
    const match =
      catalogByKey.get(`${sport}::${nameKey}`) ||
      catalogByKey.get(String(prod.slug || '').toLowerCase()) ||
      catalogByKey.get(`${sport}::${String(prod.legacyId || '').toLowerCase()}`);

    const pricingTiers =
      match && !match.isQuoteOnly && Array.isArray(match.tiers)
        ? match.tiers.map((t, idx) => ({
            tierLabel: t.label,
            minQty: TIER_BOUNDS[idx]?.minQty || 1,
            maxQty: TIER_BOUNDS[idx]?.maxQty || null,
            unitPriceUsd: Number(t.price),
            turnaroundDays: '15–25 days bulk (10 days sample)',
          }))
        : [];

    if (match) matchedCount += 1;
    if (!pricingTiers.length) quoteOnlyUpdated += 1;

    if (isApply) {
      prod.moq = 1;
      prod.leadTimeDays = '15–25 days bulk (10 days sample)';
      prod.pricingTiers = pricingTiers;
      await prod.save();
    }
    updatedCount += 1;
  }

  const dbCategories = await Category.find({ deletedAt: null });
  let categoryUpdates = 0;
  for (const cat of dbCategories) {
    let changed = false;
    const oldDesc = String(cat.description || '');
    if (/10-set|10-piece|10 set|15 set|36\.99|46\.99|54\.99|12h|12-hour|10–12|10-12|DDP/i.test(oldDesc)) {
      changed = true;
    }
    if (Array.isArray(cat.products) && cat.products.some((p) => p.price || p.t1)) {
      changed = true;
    }
    if (changed) {
      categoryUpdates += 1;
      if (isApply) {
        cat.moq = 1;
        cat.description = oldDesc
          .replace(/\b(10|15)[-\s]?(set|kit|piece)s?\s*(MOQ|minimum(\s*order)?)?/gi, 'no minimum order (1+ piece)')
          .replace(/12[-\s]?h(our)?s?/gi, '24–48 hours')
          .replace(/\$36\.99/g, '$9.27')
          .replace(/\$46\.99[–-]\$54\.99|\$46\.99/g, '$13.78');
        if (Array.isArray(cat.products)) {
          cat.products = cat.products.map((p) => {
            const pObj = p.toObject ? p.toObject() : { ...p };
            delete pObj.t1;
            delete pObj.t2;
            delete pObj.t3;
            delete pObj.t4;
            delete pObj.price;
            return pObj;
          });
        }
        await cat.save();
      }
    }
  }

  if (isApply) {
    await WebsiteSetting.findOneAndUpdate(
      { key: 'global' },
      {
        $set: {
          'announcementBar.leftText': 'MADE IN SIALKOT. NO MINIMUM ORDER (1+ PC) & FREE EXPRESS SHIPPING (DUTY PAID).',
          'manufacturingInfo.moqDefault': 'No Minimum (Order 1+ Piece; Reorders 0 Min)',
          'manufacturingInfo.sampleLeadTime': '10 Days (Credited in Full Against Bulk)',
          'manufacturingInfo.productionLeadTime': '15–25 Days After Mockup Approval',
          'manufacturingInfo.mockupTurnaround': '24–48 Hours (Free, Unlimited Revisions)',
          'manufacturingInfo.shippingTerms': 'Free Express Shipping (4–7 Days via DHL/FedEx/UPS • 50+ Countries • Duty Paid)',
          'manufacturingInfo.incotermsNote': 'All-inclusive USD pricing: fabric, cut & sew, names, numbers, logos, private labelling, packaging, freight & import duty.',
        },
      },
      { upsert: false }
    );

    for (const def of DEFAULT_PAGES_AND_SECTIONS) {
      const page = await Page.findOneAndUpdate(
        { slug: def.slug, deletedAt: null },
        { $set: { seo: def.seo } },
        { new: true }
      );
      if (page && Array.isArray(def.sections)) {
        for (const sec of def.sections) {
          await PageSection.findOneAndUpdate(
            { pageId: page._id, sectionKey: sec.sectionKey },
            {
              $set: {
                badge: sec.badge || '',
                title: sec.title || '',
                subtitle: sec.subtitle || '',
                body: sec.body || '',
                items: sec.items || [],
              },
            }
          );
        }
      }
    }

    await Blog.updateOne(
      { slug: 'basketball-uniform-cost-for-local-teams' },
      {
        $set: {
          metaDescription: 'Compare 6-tier basketball uniform costs: uniform sets from $20.19, reversible sets from $26.49, no minimum order (1+ pc) & free express duty-paid shipping.',
          excerpt: 'Compare 6-tier factory-direct basketball uniform costs for youth rec leagues, high school varsity, and local AAU clubs with no minimum order and all-inclusive shipping.',
        },
      }
    );
  }

  console.log(
    JSON.stringify(
      {
        mode: isApply ? 'APPLIED' : 'DRY_RUN',
        catalogJsonTotal: catalogProducts.length,
        dbProductsScanned: dbProducts.length,
        matchedCatalogProducts: matchedCount,
        dbProductsPreparedOrUpdated: updatedCount,
        quoteOnlyItems: quoteOnlyUpdated,
        categoriesWithLegacyTextOrPrices: categoryUpdates,
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
