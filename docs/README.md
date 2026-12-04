# ZARKO Sportswear — Enterprise CMS & Full-Stack Architecture Guide

This documentation covers the full-stack architecture, non-destructive MongoDB schema design, REST API v1 contract, Role-Based Access Control (RBAC), Cloudinary media pipeline, 16-module Admin Panel, and deployment procedures for **ZARKO Sportswear**.

---

## 1. System Architecture & Folder Structure

ZARKO Sportswear runs as a decoupled two-tier JavaScript stack:

- **Backend API & CMS Engine (`C:\Users\ABC\Downloads\dashbaord\eaySports\zarko\backend`)**
  - Runtime: Node.js ESM + Express 4 + Mongoose 8 (`port 4001` default)
  - Pattern: Modular Domain Architecture (`src/modules/<domain>/{Model,controller}.js`) paired with centralized middleware, config, routes, and additive CLI migration/backup scripts.
- **Public Storefront & Admin Dashboard (`c:\Users\ABC\Downloads\dashbaord\eaySports\zarko\zarkowear`)**
  - Runtime: React 18 + Vite 7 + Tailwind CSS + Three.js / React Three Fiber
  - Public Theme: High-contrast monochrome `#000000` / `#FFFFFF` with `6px` border radius (`rounded-[6px]`).
  - Admin Theme: Enterprise light workspace scoped inside `.admin-shell` (`#F7F7F9` canvas, `#FFFFFF` cards, `#111111` ink, `#4822A5` purple primary accent, `8px` radii).

### Backend Directory Layout

```text
backend/
├── index.js                         # Server entry point (connectDB + app.listen + SIGINT/SIGTERM)
├── package.json
├── .env.example
├── backups/                         # Local JSON snapshots (git-ignored)
├── docs/
│   └── README.md                    # System architecture & operations manual
└── src/
    ├── app.js                       # Express app factory (security, CORS, routes, error handler)
    ├── config/
    │   ├── cloudinary.js            # Stream/base64 uploads, signed URLs, responsive helpers
    │   ├── db.js                    # MongoDB connection + Windows DNS resolver fallback
    │   ├── env.js                   # Typed env loader + production JWT secret enforcement
    │   └── mail.js                  # Nodemailer SMTP delivery helper
    ├── middleware/
    │   ├── auth.js                  # JWT guard, PBKDF2 + bcrypt verifier, requirePermission
    │   ├── errorHandler.js          # Centralized asyncWrapper & structured JSON error responses
    │   ├── rateLimit.js             # Auth, public inquiry, AI proxy, and admin write limiters
    │   ├── upload.js                # Multer memoryStorage filters (15MB images/docs, 50MB media)
    │   └── validate.js              # Zod schema validation middleware
    ├── modules/
    │   ├── ai/                      # Server-side Gemini proxy (no keys exposed to Vite)
    │   ├── analytics/               # Dashboard KPIs, 14-day inquiry trend, GA4 summary
    │   ├── audit/                   # Admin ActivityLog audit trail
    │   ├── backup/                  # Non-destructive JSON export & download service
    │   ├── blogs/                   # Blog articles + BlogCategory taxonomy
    │   ├── builder/                 # 3D uniform models, patterns, and logos
    │   ├── categories/              # Sport categories + bidirectional embedded sync
    │   ├── inquiries/               # Quote, contact, mockup, and club/store CRM + notes/timeline
    │   ├── media/                   # Cloudinary DAM, folders, reference usage checker
    │   ├── navigation/              # Header, sports ribbon, 3 footer columns, mobile menu
    │   ├── notifications/           # Real-time admin bell notifications
    │   ├── pages/                   # Dynamic pages, section builder, revisions & restore
    │   ├── products/                # Normalized products catalog, bulk ops, CSV export
    │   ├── search/                  # Cross-catalog public search (products, categories, blogs, pages)
    │   ├── seo/                     # Redirects manager, SEO audit, /sitemap.xml, /robots.txt
    │   ├── settings/                # Global WebsiteSetting & HomeSettings bootstrap API
    │   ├── social/                  # Social links, WhatsApp routing & click tracking
    │   └── users/                   # RBAC Users, Roles & Permissions CRUD
    ├── routes/
    │   ├── v1.public.routes.js      # /api/v1/public/*
    │   ├── v1.admin.routes.js       # /api/v1/admin/*
    │   └── legacy.api.routes.js     # Backward-compatible /api/* storefront aliases
    ├── scripts/
    │   ├── backup.js                # npm run backup
    │   ├── cmsDefaults.js           # Idempotent RBAC, navigation, social & default CMS content
    │   ├── migrate.js               # npm run migrate (non-destructive additive backfill)
    │   ├── seed.js                  # npm run seed
    │   └── verifyApi.js             # npm test integration verification suite
    └── utils/
        ├── apiResponse.js           # Unified { ok, data, error, meta } helpers
        ├── sanitize.js              # Deep HTML/XSS & prototype pollution cleaner
        └── slugify.js               # URL slug generator
```

### Frontend Enterprise Admin Layout (`zarkowear/src/modules/admin/`)

All 16 Admin modules live under `src/modules/admin/`, wrapped by `AdminLayout.jsx` and `RequireAdmin.jsx`:

1. `AdminDashboardPage.jsx` — KPI summary cards, 14-day inquiry trend chart, recent leads
2. `AdminPagesPage.jsx` — All CMS pages, status filters (Draft / Published / Scheduled)
3. `AdminPageEditorPage.jsx` — Section builder, up/down reorder, MediaPickerModal integration, desktop/mobile live preview, revision history & restore
4. `AdminNavigationPage.jsx` — Menu locations (`header_main`, `header_sports`, `footer_company`, `footer_sports`, `footer_support`, `mobile`)
5. `AdminProductsPage.jsx` — Full product catalog CRUD, bulk actions, CSV export
6. `AdminCategoriesPage.jsx` — Sport categories & SEO metadata manager
7. `AdminInquiriesPage.jsx` — CRM pipeline (`new`, `contacted`, `in_progress`, `quotation_sent`, `approved`, `completed`, `archived`), internal notes, activity timeline, CSV export
8. `AdminMediaPage.jsx` — Cloudinary asset grid/video previews, folder tagging, copy URL, reference-check delete protection
9. `AdminSocialPage.jsx` — Social channels, WhatsApp numbers & click metrics
10. `AdminSeoPage.jsx` — Missing metadata auditor & 301/302 URL Redirects CRUD
11. `AdminSettingsPage.jsx` — Branding, announcement bar, contact info, factory highlights, testimonials, GA4/Pixel IDs, top-selling slots
12. `AdminBlogsPage.jsx` — Blog post editor & category taxonomy
13. `AdminUsersPage.jsx` — Team accounts & RBAC role/permission assignment
14. `AdminReportsPage.jsx` — Inquiry funnel breakdown & catalog analytics
15. `AdminNotificationsPage.jsx` — Admin alert feed with mark-read controls
16. `AdminActivityLogsPage.jsx` — Immutable audit log viewer (`admin`, `action`, `module`, `ip`)
17. `AdminSystemPage.jsx` — Maintenance mode toggle, backup triggers, backup JSON download

---

## 2. Database Architecture & Non-Destructive Rules

### Co-Tenant MongoDB Safety Policy
The MongoDB Atlas database (`airbnb` cluster) hosts **live ZARKO collections** alongside unrelated **co-tenant collections**:
- **Protected Co-Tenant Collections (Never Touch):** `homes`, `registerusers`, `myLoginSessions`
- **Core ZARKO Collections:**
  - Existing preserved collections: `users`, `categories`, `inquiries`, `homesettings`, `blogs`, `buildermodels`, `builderpatterns`, `builderlogos`
  - Additive enterprise collections: `roles`, `permissions`, `products`, `blogcategories`, `pages`, `pagesections`, `pagerevisions`, `navigationmenus`, `websitesettings`, `sociallinks`, `media`, `redirects`, `inquirynotes`, `inquiryactivities`, `activitylogs`, `notifications`, `backuprecords`

### Strict Migration Rules
- Never `drop()`, `deleteMany({})`, or `truncate` live collections.
- All schema migrations use `$setOnInsert` or targeted additive `$set` only for missing fields.
- Dual-write compatibility: updates to normalized `Product` documents automatically keep legacy `Category.products[]` arrays synchronized so older category routes continue working seamlessly.

### Operational CLI Commands (`backend/`)
- `npm run backup` — Captures a full JSON snapshot of ZARKO collections into `backend/backups/` and logs a `BackupRecord`.
- `npm run migrate` — Runs additive migrations (`Permissions`, `Roles`, `User` defaults, `Category` SEO defaults, normalized `Product` backfill, `WebsiteSetting`, `NavigationMenu`, `SocialLink`, and default CMS `Page`/`PageSection` records).
- `npm run seed` — Runs migrations idempotently without overwriting edited records.
- `npm test` — Runs `src/scripts/verifyApi.js` against an ephemeral HTTP server on live MongoDB and verifies public/admin APIs, SEO routes, draft guards, redirects, and co-tenant collection integrity.

---

## 3. REST API v1 & Legacy Compatibility

All responses follow a consistent envelope:
```json
{ "ok": true, "data": {}, "meta": {} }
```

### Public Endpoints (`/api/v1/public`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/v1/public/bootstrap` | Initial payload: `WebsiteSetting`, `HomeSettings`, navigation menus, social links, featured categories |
| `GET` | `/api/v1/public/home` | Legacy home settings & top-selling blocks |
| `GET` | `/api/v1/public/navigation` | Visible menus keyed by location |
| `GET` | `/api/v1/public/social-links` | Active social & WhatsApp channels |
| `POST` | `/api/v1/public/social-links/:id/click` | Increment outbound social click counter |
| `GET` | `/api/v1/public/pages/:slug` | Published CMS page + ordered visible sections (supports `?previewToken=...` for admins) |
| `GET` | `/api/v1/public/categories` | Published sport categories |
| `GET` | `/api/v1/public/categories/:slug` | Single category + products |
| `GET` | `/api/v1/public/products` | Filterable catalog (`?category=`, `?search=`, `?featured=true`, pagination) |
| `GET` | `/api/v1/public/products/:id` | Single product by `_id`, `slug`, or `legacyId` |
| `GET` | `/api/v1/public/blogs` & `/:slug` | Published blog feed and detail article |
| `GET` | `/api/v1/public/builder` | 3D uniform models, patterns, and logos |
| `GET` | `/api/v1/public/redirects/resolve?path=...` | Resolve 301/302 CMS redirect rules |
| `GET` | `/api/v1/public/search?q=...` | Unified catalog + page + blog search |
| `POST` | `/api/v1/public/inquiries/contact` | Contact / Quick inquiry submission (`multipart/form-data` or JSON) |
| `POST` | `/api/v1/public/inquiries/custom` | Custom uniform / Club & Store / Quote / Mockup submission |
| `POST` | `/api/v1/public/ai/chat` | Server-side Gemini factory assistant proxy |

### SEO & Health Endpoints
- `GET /api/ping` — Health check (`{ ok: true, ts }`)
- `GET /sitemap.xml` — Dynamic XML sitemap combining core routes, published CMS pages, categories, normalized products, and blogs
- `GET /robots.txt` — Configurable `robots.txt` driven by `WebsiteSetting.seo.robotsTxt` + `Sitemap` directive

### Admin Endpoints (`/api/v1/admin`)
Requires `Authorization: Bearer <jwt>` (or `admin_token` HttpOnly cookie) and matching RBAC permission:
- **Auth**: `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`, `POST /auth/logout`, `PUT /auth/profile`
- **Dashboard & Reports**: `GET /dashboard/summary`, `GET /analytics/overview`
- **Pages & Sections**: CRUD on `/pages`, `/pages/:pageId/sections`, `PUT /pages/:pageId/sections/reorder`, `POST /pages/:pageId/revisions/:revisionId/restore`
- **Navigation**: `GET /navigation`, `PUT /navigation/:location`
- **Catalog**: CRUD on `/categories`, `/products`, `POST /products/bulk`, `GET /products/export/csv`, plus `/builder/{models,patterns,logos}`
- **Inquiries CRM**: `GET /inquiries`, `GET /inquiries/export/csv`, `GET /inquiries/:id`, `PUT /inquiries/:id`, `POST /inquiries/:id/notes`, `DELETE /inquiries/:id`
- **Media Library**: `GET /media`, `GET /media/signature`, `POST /media/upload`, `POST /media/register`, `GET /media/:id/usage`, `PUT /media/:id`, `DELETE /media/:id`
- **Social, SEO, Settings, Blogs**: Full CRUD endpoints for `/social-links`, `/redirects`, `/seo/audit`, `/settings`, `/home-settings`, `/blogs`, `/blog-categories`
- **Users, Audit, Notifications, Backups**: `/users`, `/roles`, `/activity-logs`, `/notifications`, `/backups`, `/backups/:id/download`

### Legacy Aliases (`/api/*`)
Existing frontend callers (`zarkowear/src/services/api.js`) continue to work via `src/routes/legacy.api.routes.js` (`/api/categories`, `/api/category/:slug`, `/api/product/:id`, `/api/home/*`, `/api/inquiry/contact`, `/api/inquiry/custom`, `/api/admin/*`).

---

## 4. RBAC Roles & Permissions Matrix

### Available Permission Keys (19)
`dashboard.view`, `pages.read`, `pages.write`, `navigation.write`, `products.read`, `products.write`, `inquiries.read`, `inquiries.write`, `media.read`, `media.write`, `media.delete`, `social.write`, `seo.write`, `settings.write`, `blogs.write`, `users.manage`, `reports.view`, `audit.view`, `backup.manage`

### System Roles (6)
| Role | Slug | Granted Capabilities |
| :--- | :--- | :--- |
| **Super Admin** | `super_admin` | `*` (Unrestricted access) |
| **Admin** | `admin` | `*` (Full operational CMS & team control) |
| **Content Editor** | `editor` | Dashboard, Pages (read/write), Navigation, Products (read/write), Media (read/write), Blogs, SEO |
| **Media Manager** | `media_manager` | Dashboard, Media (read/write/delete), Products (read), Pages (read) |
| **Sales Manager** | `sales_manager` | Dashboard, Inquiries (read/write), Products (read), Reports |
| **Viewer** | `viewer` | Read-only access to Dashboard, Pages, Products, Inquiries, Media, Reports |

---

## 5. Cloudinary Media Pipeline

1. **Upload Flows**:
   - **Backend Multer Stream (`POST /api/v1/admin/media/upload`)**: Streams buffers directly to Cloudinary without leaving orphaned files on disk, supporting up to 12 files per batch.
   - **Direct Signed Upload (`GET /api/v1/admin/media/signature` + `POST /api/v1/admin/media/register`)**: Allows browser-direct upload for large factory MP4/WebM reels cleanly within payload limits.
2. **Automatic Optimization (`ResponsiveMedia.jsx` & `cloudinary.js`)**:
   - Images store `publicId`, `secureUrl`, `width`, `height`, `format`, `bytes`, `folder`, `tags`, `altText`, and `caption`.
   - Delivery URLs inject `f_auto,q_auto` responsive widths (`400`, `800`, `1200`) and poster/HLS transformations for videos.
3. **Reference Deletion Protection (`HTTP 409 MEDIA_IN_USE`)**:
   - Before deleting an asset (`DELETE /api/v1/admin/media/:id`), `findMediaReferences` scans `Product`, `Category`, `PageSection`, `Blog`, `WebsiteSetting`, `HomeSettings`, and `BuilderModel`/`BuilderPattern`.
   - If referenced, the backend blocks accidental deletion (`409 MEDIA_IN_USE`) and returns the exact usages unless explicitly overridden with `?force=true`.

---

## 6. Security & Environment Configuration

- **Auth & Legacy Password Support**: `src/middleware/auth.js` verifies both `bcryptjs` hashes and legacy `pbkdf2` (`salt:hash`, `10000` iterations, `32`-byte key, `sha256`, `crypto.timingSafeEqual`) so all pre-existing admin users sign in without password resets.
- **Session & JWT**: Admin tokens store safely without artificial 1-minute kicks; configurable idle timeout defaults to 60+ minutes (`WebsiteSetting.security.adminIdleTimeoutMinutes`).
- **API Hardening**: `helmet`, strict origin `cors`, `express-mongo-sanitize`, recursive `xss` body sanitization, Zod validation, and endpoint-specific `express-rate-limit` rules.
- **Zero Client Secrets**: `VITE_OPENAI_*` and `VITE_HF_*` keys were purged from `zarkowear/.env`; AI assistant requests route strictly through `POST /api/v1/public/ai/chat` using `process.env.GEMINI_API_KEY` on the server.

Required `backend/.env` keys (see `backend/.env.example`):
- `PORT=4001`
- `MONGO_URI=...`
- `JWT_SECRET=...` (enforced minimum strength in `NODE_ENV=production`)
- `CLIENT_ORIGIN=http://localhost:5173,https://www.zarkosportswear.com`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `INQUIRY_NOTIFY_EMAIL`
- `GEMINI_API_KEY`

---

## 7. Deployment & Verification Checklist

1. **Pre-Deploy Snapshot**:
   ```bash
   cd backend
   npm run backup
   npm run migrate
   ```
2. **Backend Automated Integration Suite**:
   ```bash
   cd backend
   npm test
   ```
   Verifies health, dynamic sitemap/robots, bootstrap payload, catalog search, RBAC unauthenticated 401 guard, authenticated dashboard summary, redirect CRUD resolution, draft visibility protection, and co-tenant collection counts.
3. **Frontend Production Build & Prerender**:
   ```bash
   cd zarkowear
   npm run build
   ```
   Builds Vite production assets into `zarkowear/dist/` and runs `prerender.js` to output SEO-ready HTML shells and `sitemap.xml`.
4. **Live Port 4001 Cutover**:
   Ensure any earlier legacy Node process running on port `4001` (e.g., an older `wear-backend` process) is stopped before starting the new CMS server:
   ```bash
   cd backend
   npm start
   ```
   Verify `GET http://localhost:4001/api/v1/public/bootstrap` returns HTTP `200`.
