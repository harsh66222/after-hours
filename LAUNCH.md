# Cloud preview and launch status

Hosted preview: https://after-hours-perfumes.netlify.app

Admin: https://after-hours-perfumes.netlify.app/admin (use the provisioned Supabase account).

Netlify Free is connected to `harsh66222/after-hours`, branch `main`, through a read-only deploy key and push webhook. Scoped environment variables configure Supabase. No domain or paid plan was purchased. This is a coming-soon preview, not a checkout accepting orders.

## Implemented

- Customer account UI and server-side Auth lifecycle: login, signup preparation, email confirmation, resend, reset, current-password-confirmed changes, refresh and logout. Public email operations remain unavailable pending custom SMTP. See `AUTH-SETUP.md`.

- Set `AH_BACKEND=supabase` and `NEXT_PUBLIC_STORE_CLOUD=true` together.
- Supabase catalog, brand story, admin login, product edits and image uploads.
- `supabase/migrations/001_cloud.sql` adds RLS-protected store tables and a public image bucket with admin-only upload permissions. Apply once after the existing products table.
- `002_catalog_copy.sql` fills blank concept descriptions and notes without resetting prices or inventory.
- Only users explicitly entered in `admin_members` have admin access. New users and ordinary customers never become admins automatically.
- One-hour HttpOnly admin access cookies; Supabase verifies sessions server-side. Re-login after expiry. Public setup and cloud simulated payments are disabled.
- No invented reviews/ratings in cloud mode. Public review submission is closed pending launch moderation and abuse protection.
- Cloud checkout is closed in both UI and API. No payment or delivery details are accepted in the preview.
- Netlify and Vercel refuse local-file backend operation, preventing accidental deployment of the local demo API.

## Private configuration

Use `.env.example` as a template for local `.env.local` and Vercel project environment variables. Never commit private environment files, customer records or credentials. The publishable key is sufficient for these protected catalog/admin operations; no service-role key is used.

## Validation

`npm run build` and `npm test`. Tests force the isolated local backend. With cloud mode serving locally on port 3219, `node scripts/check-cloud-security.mjs` checks the real cloud catalog and unauthenticated API restrictions. Set `CHECK_BASE_URL` to check a deployment. It performs no writes.

## Still needed before sales

The owner's admin account is provisioned; a browser-authenticated admin write/upload check remains to be completed. Finish real payment integration, transactional inventory reservations, verified webhooks, durable guest order status, email confirmations and recovery, refunds, monitoring and backups. `store_orders` is prepared but this preview intentionally cannot create paid orders. Add approved business contact details, actual prices and products, delivery and return policies. Enable indexing only when final public content is approved.

Do not describe this preview as a store accepting real orders.
