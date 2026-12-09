# EyeKart live CRUD and Supabase setup

This setup replaces the read-only Vercel snapshot only after the Supabase project, schema, Edge Function and first authorized admin profile are verified. Do not turn on `VITE_EYEKART_LIVE_MODE` before the tests pass.

## Direct access — no sign-in (2026-12-09, PR #7)

On Oram's request the sign-in screen was removed. The dashboard now opens directly, with no login, and every request runs as the shared **EyeKart Team** administrator:

- The frontend sends only the publishable `apikey` header — no session token.
- The `eyekart-api` Edge Function is deployed with **"Verify JWT with legacy secret" OFF**, so the gateway no longer rejects no-token requests with 401. Requests without a token get a shared team profile (see below); requests that still carry a token from an older cached session follow the old verified-JWT path.
- On first use the function creates the backing profile once (Admin API, service role): Auth user `team@eyekart-supply.local` ("EyeKart Team") plus an `app_users` row with role ADMIN, then reuses it. This keeps the existing RPC actor checks working — they require a real, active `app_users` row — and the audit trail records **"EyeKart Team"** for every change.
- The open sign-up design below (step 5, first account = ADMIN) is superseded: nobody signs up any more, and no new accounts are created from the app. The old Auth accounts from Nov 2026 were deleted during cleanup; only the team profile exists.
- **Trade-off, read before sharing the link:** the audit trail shows "EyeKart Team", not which person made a change, and anyone with the live link has full admin access. Share the link only inside the team.

## Intended architecture

- Vercel serves the React/Vite dashboard.
- The `eyekart-api` Supabase Edge Function reads the server-owned `app_users` role and performs inventory CRUD with the service role key kept inside Supabase. (Supabase Auth is no longer used by the app; the function only keeps the token path for older cached sessions.)
- Postgres transactions in `adjust_branch_stock` update all three category balances, generate movement/audit rows and refresh low-stock alerts atomically.
- The branch record's `updated_at` is checked on save. If another user has changed the counter since it was opened, the API returns HTTP 409 instead of silently overwriting newer data.
- Live dashboards refresh every five seconds; the user who saves gets an immediate refresh after the successful write.
- The browser receives only the project URL and publishable key; it never receives the Supabase service-role/secret key.

## Schema baseline

Apply `supabase/schema.sql` to the **new dedicated EyeKart Supabase project** only. It creates the tables, enables RLS, revokes direct table access from `anon` and `authenticated`, grants the Edge Function's `service_role` access, installs audited stock/warehouse/dispatch/receipt RPCs, and seeds the 35 screenshot-confirmed branch rows only.

Expected initial branch balances: Male 1,500; Female 1,830; Kids 410; total 3,740. It does not import orders or movements from the old JSON because those were confirmed demo data. It intentionally leaves `warehouse_inventory` empty until a physical warehouse count is confirmed.

New Supabase projects no longer automatically expose new tables through the Data API as of the October 2026 change. This app does not require exposing the tables to client roles: its Edge Function is the only database caller. Keep RLS on and do not grant browser roles table access.

## Provisioning steps

1. Create the dedicated Supabase project under the owner-confirmed organization and a region suitable for Kenya/production traffic.
2. Apply `supabase/schema.sql` once through Supabase database migration tooling. Check that 35 branches sum to 3,740 and that four initial zero-stock alerts exist. Check `app_users` starts empty and warehouse inventory is absent.
3. Deploy `supabase/functions/eyekart-api/index.ts` as the `eyekart-api` Edge Function with **JWT verification OFF** ("Verify JWT with legacy secret" disabled) — the function itself serves the shared team profile for no-token requests. The function uses Supabase's server-managed `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_ANON_KEY` fallback. Never copy its privileged key to Vercel or the frontend.
4. Apply `supabase/migrations/002_open_signup.sql` once. It installs `provision_app_user`, which the Edge Function calls the first time a signed-in member has no profile. (Kept for older cached sessions only — see Direct access above.)
5. In Supabase Auth settings, turn **Confirm email off** and set the Site URL to the live Vercel URL. (Open sign-up, decided 2026-11-05, is superseded by direct access on 2026-12-09: nobody signs up any more. Anyone with the live link has full admin access, so share the link only inside the team.)
5. Obtain the project URL and publishable key and configure these **Vercel Production build variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_EYEKART_LIVE_MODE=true`
   These are public project settings; no service role secret is needed in Vercel.
6. Redeploy Vercel after setting build variables. Live mode opens the dashboard directly — no sign-in screen — and does not allow the old preset demo-user identity to authorize writes.
7. Open the live dashboard: the first API call auto-creates the shared EyeKart Team profile (ADMIN). Test the API routes below before enabling normal stock operations for staff. Never trust browser role fields.

## Required pre-production test checklist

- `/functions/v1/eyekart-api/health` returns `LIVE_CRUD` without any token (gateway JWT verification is off).
- `GET /functions/v1/eyekart-api/me` without a token returns the EyeKart Team profile with role ADMIN.
- Signed-out branch reads return 35 branches summing to 3,740.
- A signed-in user with an inactive `app_users` profile receives 403 (token path only, for older cached sessions).
- Update one test branch by +1 and save with an audit reason; verify branch balance, total, movement audit and alert all update, then reverse the change so the baseline stays pristine.
- Refresh the page and reopen the counter; the saved value must remain.
- Repeat from a second browser/session; the change should appear within the refresh interval.
- Send a stale `expectedUpdatedAt`; the API must return 409 and preserve the newer balance.
- Try negative quantities, missing audit reason, unassigned branch, and unauthorized admin endpoints; each must fail without changing stock.
- Confirm dispatch fails until a physical warehouse count is explicitly initialized.
- Confirm old JSON demo orders/movements were never imported.
- Run Supabase security advisors and verify the service/secret key never appears in browser assets or Vercel build variables.

## Current state

Live since 2026-11-06: schema applied, Edge Function deployed, Vercel production on main, 35 branches / 3,740 frames verified, baseline pristine (0 orders, 0 movements). Direct access (no sign-in) live since 2026-12-09 (PR #7). Note: the free-tier Supabase project pauses after ~7 days of inactivity — the dashboard then fails with a network error until the project is resumed from the Supabase dashboard (first pause/resume: 2026-12-09).
