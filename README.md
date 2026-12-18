# AFTER HOURS — perfume storefront

This repo is built with an agent team.

Live preview: https://after-hours-perfumes.netlify.app. The Supabase catalog/admin adapter and protected image storage are implemented. Checkout remains closed in cloud mode. Read [LAUNCH.md](LAUNCH.md) for the current setup and remaining sales-launch work. The local-demo instructions below apply when `AH_BACKEND` is not `supabase`.

Customer accounts: `/login`, `/signup`, `/account` and password recovery pages are implemented. Existing verified users can sign in. Public signup and email sending remain gated until a custom sender is connected; see [AUTH-SETUP.md](AUTH-SETUP.md). Tests cover the authentication lifecycle with a mock provider, not real email delivery.

A Next.js storefront and backend based on the approved light ivory perfume concepts, with separate cloud-preview and local-demo modes.

## Start on Windows

Node.js 20.9+ is required (Node 24 was used here).

```powershell
cd "C:\Users\mrhar\Documents\Codex\2026-10-29\de\outputs\after-hours"
npm.cmd install
npm.cmd run dev
```

Open **http://127.0.0.1:3000**. The server binds to your computer's loopback address only. Stop it with Ctrl+C in its terminal. If port 3000 is occupied, Next prints the alternate local port.

For a production-mode local run, stop the dev server first:

```powershell
npm.cmd run build
npm.cmd start
```

## Admin

Visit **http://127.0.0.1:3000/admin**. On first use, choose your admin email and a password of at least 12 characters. There is no default password. Keep it safe: email password recovery is not connected.

The admin can add new bottles and edit existing products, upload front/back/side/uncapped images, set prices/stock/sizes, save drafts or publish, and add optional fictional character stories and portraits. It can also update the brand story, inspect orders, and set fulfilment status and tracking. Coupons and refunds are not implemented.

## Add a bottle

1. Sign in at `/admin`, open **Collection**, then click **Add bottle**.
2. Enter a name, description, notes, price, stock and size. The URL slug is generated from the name and can be adjusted before saving. Slugs must be unique.
3. Upload JPG, PNG or WebP images (up to 5 MB each). A front image is required to publish; back, side and atomizer views are optional. Only available views are shown on new products.
4. Optionally add an original fictional character, story and portrait.
5. Choose **Draft** to keep it hidden, or **Published** to show it in the local collection. Click **Add bottle** to save.

Uploaded images are decoded, resized and converted to WebP, stored in `data/uploads/`, and served through `/api/media/`. They survive restarts and rebuilds. Keep the entire `data/` folder when backing up the local store; source ZIPs intentionally exclude private store data. New products start with no reviews or invented ratings.

## Try the complete flow

1. Explore the collection. All pages display the original approved bottle renders. Product pages also have selectable Front, Back, Side and Atomizer concept views, previous/next controls and an enlarged viewer. The 3D option and pointer effects have been removed.
2. Add a fragrance, change quantity, and open the bag.
3. Enter **sample** contact and Indian delivery details.
4. Choose a simulated payment method. Test failure/cancellation, then success.
5. View the confirmation and tracking page.
6. Open admin to see the saved order, stock deduction and demo revenue.
7. Meet each perfume's original fictional character: Solen (Equus), Vesper (Regalia), and Zephyr (Aer). Character art, stories and illustrative mood profiles appear on product pages and in the homepage Scent Universe section.
8. View clearly labelled demo ratings and fictional example reviews. Submit a local demo review to test persistence and aggregation; reviews are not verified purchases. Ratings update in the product page, and refreshed catalog data includes new feedback.

The UPI/card/netbanking selectors are demonstrations, **not a connected Razorpay gateway**. No real money is charged, no card data is collected, no email is sent and no package is shipped.

## Technology and data

- Next.js / React / JavaScript; responsive custom CSS.
- Product renders in `public/products/` preserve the glass finish and sculptural caps from the approved concepts. They are static images without rotation or pointer effects.
- Next.js route handlers provide the local backend.
- `data/store.json` is created automatically and persists products, orders, local demo reviews, admin password hash and hashed sessions. Existing data gains a reviews array without resetting products or orders. It is excluded from Git.
- Bag: localStorage. Current order and private tracking token: sessionStorage (one browser tab/session).
- Password hashing: Node scrypt with random salt. Admin session: HTTP-only SameSite=Strict cookie; server-side permission checks and same-origin mutation checks.
- Prices and stock are checked on the server; serialised atomic writes prevent overselling within this **single local process**. Successful demo payment is idempotent.
- Bodoni Moda display type, Cinzel branding and Manrope interface text are bundled locally through Fontsource; no Google Fonts connection is needed.

## Checks

```powershell
npm.cmd run build
npm.cmd test
```

Tests start a separate loopback server on port 3217 and use an isolated `work/test-*` data directory. They do not modify your store data or admin account. Integration checks cover product creation, duplicate slugs, draft visibility, publication, custom characters, image upload authentication/validation, uploaded media delivery, new-product checkout and page responses, authentication, origin checks, invalid quantities, server pricing, payment outcomes, inventory, duplicate payment handling, concurrent stock competition, product/story edits, fulfilment, logout and demo-review validation/persistence/aggregation. The product renders, character content and ratings were checked in the in-app browser. The 3D controls were subsequently removed at the user’s request.

## Before any future public launch

This is deliberately configured as a local demo. There is no hosting configuration, domain, Supabase project, payment account or third-party email account.

For public operation, replace the local file adapter with PostgreSQL/Supabase and transactional inventory; remove the demo payment endpoint; connect Razorpay with server-created payment orders, signature verification, captured-payment webhooks and reconciliation; configure authenticated fulfilment tracking, email, backups, rate limits and admin recovery; replace placeholder products/prices/content and approve store policies. The local first-admin setup must become an invitation or provisioning flow. Generated UI prices are illustrative.

## Main files

- `components/Store.js`: customer pages and admin panel.
- `components/AdminProducts.js`: Add bottle and product editor.
- `lib/products.js`: product validation and image selection.
- `lib/uploads.js`: validated local image storage.
- `components/ProductVisual.js`: original static bottle renders.
- `components/ProductGallery.js`: four-view product galleries and an accessible native-dialog enlarged viewer. Additional angles are generated concept images, not manufacturing photography.
- `app/gallery.css`: gallery styling and Cinzel navigation labels.
- `app/globals.css`: light theme and mobile layouts.
- `app/api/[[...path]]/route.js`: backend endpoints.
- `lib/db.js`: seed products and durable local storage.
- `public/collection-concept.png`: original generated collection concept.

The code, local data and accounts remain yours. Do not publish `data/` or any private environment files.

## Supabase connection preparation

The products table is available in Supabase. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the ignored .env.local file, then run `node scripts/check-supabase.mjs` for a read-only connectivity check. No secret/service-role key is required for this check. The storefront, admin and demo checkout still use local storage; the cloud backend migration has not been performed. Do not deploy this local demo as a real checkout.
