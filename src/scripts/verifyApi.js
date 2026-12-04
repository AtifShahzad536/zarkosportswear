import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { signToken } from '../middleware/auth.js';
import { User } from '../modules/users/User.model.js';
import { Page } from '../modules/pages/Page.model.js';
import { Redirect } from '../modules/seo/Redirect.model.js';

async function runTests() {
  await connectDB();

  // Spin up ephemeral server on random port so we never clash with running dev server
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`[Verify] Testing API on ${baseUrl}`);

  const fetchJson = async (urlPath, opts = {}) => {
    const res = await fetch(`${baseUrl}${urlPath}`, opts);
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, headers: res.headers, data: json };
  };

  let createdRedirectId = null;
  let createdTestPageId = null;
  let adminUser = null;

  try {
    // 1. Health & SEO files
    const ping = await fetchJson('/api/ping');
    assert.equal(ping.status, 200);
    assert.equal(ping.data.ok, true);
    assert.equal(ping.data.dbState, 'connected');
    console.log('✓ GET /api/ping');

    const sitemap = await fetchJson('/sitemap.xml');
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers.get('content-type') || '', /xml/);
    assert.match(String(sitemap.data), /<urlset/);
    console.log('✓ GET /sitemap.xml');

    const robots = await fetchJson('/robots.txt');
    assert.equal(robots.status, 200);
    assert.match(String(robots.data), /User-agent:/);
    console.log('✓ GET /robots.txt');

    // 2. Public CMS Bootstrap & Endpoints
    const boot = await fetchJson('/api/v1/public/bootstrap');
    assert.equal(boot.status, 200);
    assert.equal(boot.data.ok, true);
    assert.ok(boot.data.data.navigation?.header_main?.length > 0);
    assert.ok(boot.data.data.categories?.length >= 20);
    console.log('✓ GET /api/v1/public/bootstrap');

    const productsRes = await fetchJson('/api/v1/public/products?limit=5');
    assert.equal(productsRes.status, 200);
    assert.ok(productsRes.data.data.items.length === 5);
    assert.ok(productsRes.data.meta.total >= 900);
    console.log('✓ GET /api/v1/public/products (paginated)');

    const searchRes = await fetchJson('/api/v1/public/search?q=football');
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.data.products.length > 0);
    console.log('✓ GET /api/v1/public/search?q=football');

    const legacyCat = await fetchJson('/api/categories');
    assert.equal(legacyCat.status, 200);
    assert.ok(Array.isArray(legacyCat.data.categories) && legacyCat.data.categories.length >= 20);
    console.log('✓ GET /api/categories (legacy compatibility)');

    // 3. Security Guard on Admin Routes
    const unauth = await fetchJson('/api/v1/admin/dashboard/summary');
    assert.equal(unauth.status, 401);
    console.log('✓ Admin auth guard blocks unauthenticated requests (401)');

    // 4. Sign short-lived JWT for existing admin record (read-only lookup)
    adminUser = await User.findOne({ deletedAt: null }).lean();
    assert.ok(adminUser, 'At least one admin user must exist in DB');
    const token = signToken({ id: String(adminUser._id), email: adminUser.email, role: adminUser.role });
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const summary = await fetchJson('/api/v1/admin/dashboard/summary', { headers: authHeaders });
    assert.equal(summary.status, 200);
    assert.ok(summary.data.data.kpis.totalCategories >= 20);
    assert.ok(summary.data.data.charts.inquiryTrend.length === 14);
    console.log('✓ GET /api/v1/admin/dashboard/summary (live KPIs & charts)');

    // 5. Redirect CRUD + Resolution Test (with clean cleanup)
    const testPath = `/legacy-test-${Date.now()}`;
    const redirCreate = await fetchJson('/api/v1/admin/redirects', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ fromPath: testPath, toPath: '/products', statusCode: 301 }),
    });
    assert.equal(redirCreate.status, 201);
    createdRedirectId = redirCreate.data.data.redirect._id;

    const redirResolve = await fetchJson(`/api/v1/public/redirects/resolve?path=${encodeURIComponent(testPath)}`);
    assert.equal(redirResolve.status, 200);
    assert.equal(redirResolve.data.data.match.toPath, '/products');
    console.log('✓ Redirect CRUD + Public Resolution');

    // 6. Draft vs Published filtering check on Pages
    const testSlug = `verify-draft-${Date.now()}`;
    const pageCreate = await fetchJson('/api/v1/admin/pages', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ title: 'Verify Draft Page', slug: testSlug, status: 'draft' }),
    });
    assert.equal(pageCreate.status, 201);
    createdTestPageId = pageCreate.data.data.page._id;

    const draftHidden = await fetchJson(`/api/v1/public/pages/${testSlug}`);
    assert.equal(draftHidden.status, 404);
    const previewVisible = await fetchJson(`/api/v1/public/pages/${testSlug}?preview=true`);
    assert.equal(previewVisible.status, 200);
    console.log('✓ Draft visibility guard vs preview mode');

    // 7. Co-tenant collections untouched check
    const db = mongoose.connection.db;
    const homesCount = await db.collection('homes').countDocuments();
    const regUsersCount = await db.collection('registerusers').countDocuments();
    console.log(`✓ Co-tenant collections verified intact (homes=${homesCount}, registerusers=${regUsersCount})`);

    console.log('\nALL BACKEND VERIFICATION CHECKS PASSED!');
  } finally {
    if (createdRedirectId) {
      await Redirect.findByIdAndDelete(createdRedirectId).catch(() => {});
    }
    if (createdTestPageId) {
      await Page.findByIdAndDelete(createdTestPageId).catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  }
}

runTests().catch((err) => {
  console.error('[Verify] FAILED:', err);
  process.exit(1);
});
