# Zarko Sportswear — Backend

Node.js + Express + MongoDB + EJS backend for the Zarkowear React storefront (`../zarkowear`) and admin panel.

Structure & feature set are modeled on the EAY-Sports Laravel admin, **excluding the dealer portal** (no B2B, no coupons, no retail checkout, no size charts).

## Quick start

```bash
# 1. Install
cd zarko/backend
npm install

# 2. Configure — .env already has Mongo URI, SMTP, Cloudinary from the parent env.
#    Verify PORT (default 4000) and JWT_SECRET.

# 3. Seed the DB (creates the admin user + 13 category slugs + home defaults)
npm run seed
#    Default admin: admin@zarko.local  /  admin123   (change these in .env → SEED_ADMIN_*)

# 4. Run
npm run dev        # nodemon
# or
npm start
```

The server boots on `http://localhost:4000`.

- Admin login (EJS): http://localhost:4000/admin/login
- React frontend still talks to the same backend at `VITE_API_BASE=http://localhost:4000`.

## Endpoints

### Public (no auth) — consumed by the React frontend
| Method | Path |
|---|---|
| `GET`  | `/api/home` |
| `GET`  | `/api/home/settings` |
| `GET`  | `/api/home/topSelling` |
| `GET`  | `/api/categories` |
| `GET`  | `/api/category/:slug` |
| `GET`  | `/api/product/:id` |
| `GET`  | `/api/:slug/products` |
| `GET`  | `/api/builder/config` |
| `POST` | `/api/inquiry/contact` (JSON) |
| `POST` | `/api/inquiry/custom` (multipart or JSON) |
| `POST` | `/api/decal/upload` (multipart `file`) |
| `POST` | `/api/model/upload` (multipart `file`) |
| `POST` | `/api/auth/login` |

### Admin JSON (Bearer JWT) — also consumed by the React AdminHome page
| Method | Path |
|---|---|
| `GET`  | `/api/admin/home` |
| `PUT`  | `/api/admin/home` |
| `GET`  | `/api/admin/uploads` |
| `POST` | `/api/admin/upload` |

### Server-rendered admin (EJS, cookie session — same JWT)
| Path | Description |
|---|---|
| `/admin/login` | Login page |
| `/admin` | Dashboard (stats) |
| `/admin/categories` | Category CRUD |
| `/admin/categories/:slug/products` | Product CRUD (embedded per category) |
| `/admin/products` | All products (flat view) |
| `/admin/home/hero` | Hero images |
| `/admin/home/testimonials` | Testimonials |
| `/admin/home/top-selling` | Top selling items |
| `/admin/home/quick-categories` | Quick categories carousel |
| `/admin/home/partners` | Partner logos |
| `/admin/home/value-props` | Value propositions |
| `/admin/footer-settings` | Footer email/phone/social/links |
| `/admin/pages/{about\|faq\|privacy\|terms}/edit` | Corporate pages CMS |
| `/admin/builder-models` | 3D builder GLB models |
| `/admin/builder-patterns` | Builder patterns library |
| `/admin/builder-logos` | Builder logo library |
| `/admin/inquiries` | Inquiries list + detail + PDF invoice |
| `/admin/uploads` | Upload library |
| `/admin/settings` | Site settings (maintenance mode, show reviews/prices) |
| `/admin/profile` | Admin profile + password change |

## Architecture notes

- **Auth**: JWT emitted at `POST /api/auth/login`. React frontend keeps it in `localStorage.wc_admin_token` and sends as `Bearer`. EJS admin sets the same token in an HttpOnly cookie so form navigation works without JS.
- **Categories & Products**: single Mongo `categories` collection with `products[]` embedded (matches the shape the React frontend expects — `products` inline on `GET /api/category/:slug`).
- **Home / Site settings**: two singleton documents keyed by `{ key: 'default' }`.
- **Pages CMS**: `page_contents` collection with composite unique index `(pageKey, sectionKey)` — per-page section schemas match the EAY page structure (about → hero/stats/values/team, etc.).
- **Uploads**: Multer writes to `./uploads/`, served at `/uploads/<name>`. If Cloudinary is configured (`CLOUDINARY_CLOUD_NAME` + key + secret), uploads go there and return the secure URL. Falls back to local otherwise.
- **Inquiries**: single `inquiries` collection covers both `contact` and `custom` submissions (discriminated by `type`). Admin can update status, add notes, print invoice.
- **Mail**: `nodemailer` + Gmail SMTP (creds in `.env`). Fires an admin notification on every new inquiry. Fails silently if not configured.

## Explicit non-goals

- No dealer portal / B2B
- No coupons
- No retail orders / checkout (the frontend doesn't have one — inquiries only)
- No customer accounts / registration / login
- No order statuses lookup table
- No size charts
- No separate banners / showcase videos / home-categories tables (all folded into `HomeSettings`)
- No separate contact-queries table (folded into `Inquiry`)

## Frontend re-point

The React app at `../zarkowear/.env` now points at `http://localhost:4000`. Change back to `https://wear-backend-seven.vercel.app` (or your deployed backend URL) for production.

## Sibling `wear-backend/` folder

The parent workspace contains an older Express backend at `../../wear-backend/` — that is the currently-deployed backend at `wear-backend-seven.vercel.app`. **This project (`zarko/backend/`) is a fresh, EAY-parity rewrite** and does not depend on or modify `wear-backend/`. Feel free to migrate off it when this one is production-ready.
