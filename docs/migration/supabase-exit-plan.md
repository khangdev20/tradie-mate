# Plan to fully leave Supabase

**Goal:** Replace Supabase with **Better Auth** (login) + **Cloudflare R2** (file storage) + **Managed Postgres** (database). Once done, the project no longer calls Supabase anywhere.

Date drafted: 2026-11-28. Scope: `tradie-mate-api` and `tradie-mate-app`.

---

## 1. What Supabase is doing (current state)

| Role | Where it is used | Replaced by |
|---|---|---|
| SMS OTP login | `api/src/routes/auth/handler.ts`, `app/src/store/auth.store.ts` | Better Auth + Twilio |
| Google / Apple login | `api/.../auth/handler.ts` (`signInWithIdToken`) | Better Auth social |
| Email/password login | `api/.../auth/handler.ts` | Better Auth email+password |
| Issue & verify JWT | `api/src/middleware/auth.middleware.ts` (`getUser`) | Better Auth session/JWT |
| Session refresh | server + `app/.../auth.store.ts` | Better Auth session |
| Database (Postgres) | `api/src/config/db.ts` via Drizzle | Managed Postgres (change the URL only) |
| File storage | **already moved to R2** in a previous step | — (done) |

**Key point:** The database is already plain Postgres (Drizzle + `postgres-js`), so changing the Postgres provider **requires no code changes**, only a new connection string and a data transfer. The most effort-intensive part is **Auth**.

---

## 2. Hard points to handle first

1. **User ID.** Currently `tradies.auth_user_id` (uuid) and `tradie_auth_methods.provider_id` store the **Supabase user ID**. Better Auth creates its own IDs. We must map old IDs → new IDs during migration, otherwise users lose their accounts.
2. **Email passwords.** The password hashes live in Supabase Auth and cannot be extracted. Handling: force email users to reset their password once after the switch, or export the hashes if Supabase allows it (usually it does not).
3. **SMS OTP.** Supabase currently sends the SMS itself. After removing it, the API generates the OTP code itself, stores it in Redis (already in place), and sends it via **Twilio** (the Twilio env vars already exist). The app no longer calls `supabase.auth` but calls the API instead.
4. **Google/Apple token.** Previously Supabase verified the id_token on our behalf. From now on we verify it ourselves using Better Auth's library (or `google-auth-library` / Apple JWKS verification).
5. **Old file data** on Supabase Storage (if any): copy it to R2 before shutting Supabase down.

---

## 3. The phases

### Phase 0 — Preparation (do not touch production)
- [ ] Create Managed Postgres (Railway/Neon). Get `DATABASE_URL` + `DIRECT_DATABASE_URL`.
- [ ] Create an R2 bucket + API token + public URL. Fill `R2_*` into `.env`.
- [ ] Create a Google OAuth client (web + iOS + Android) and an Apple Sign in key — directly, not through Supabase.
- [ ] Set up a staging environment to test everything before touching real users.

### Phase 1 — Move the Database to Managed Postgres
- [ ] `pg_dump` from Supabase's Postgres (only the `public` schema + app data, excluding Supabase's `auth` schema).
- [ ] `pg_restore` into the new Managed Postgres.
- [ ] Change `DATABASE_URL` / `DIRECT_DATABASE_URL` to the new DB.
- [ ] Run `npm run db:migrate` to confirm the schema matches. Run the tests.
- [ ] **No code changes needed** (`config/db.ts` stays as is).

### Phase 2 — Replace Auth with Better Auth (the largest part)
Install: `npm i better-auth` (API), and configure the Drizzle adapter to point at the same Postgres.

- [ ] Add the Better Auth tables (user, session, account, verification) via a Drizzle migration.
- [ ] **Email + password:** enable the email/password plugin.
- [ ] **Google + Apple:** configure social providers with their own client ID/secret.
- [ ] **SMS OTP:** enable the phone-number plugin; the SMS-sending function calls Twilio (the `services/` foundation already exists). OTPs are stored/rate-limited via Redis as today.
- [ ] Rewrite `api/src/routes/auth/handler.ts`:
  - `sendOtp` / `verifyOtp` → Better Auth phone plugin.
  - `emailRegister` / `emailLogin` / `forgotPassword` → Better Auth email.
  - `oauthCallback` / `sso` → Better Auth social verify.
  - `refresh` / `logout` → Better Auth session.
- [ ] Rewrite `api/src/middleware/auth.middleware.ts`: verify the Better Auth session instead of `supabaseAdmin.auth.getUser`.
- [ ] Keep the `tradies` / `tradie_auth_methods` tables unchanged; map `auth_user_id` to the Better Auth user ID.

### Phase 3 — Migrate user accounts
- [ ] Script: for each old Supabase user, create the corresponding Better Auth user; record old ID → new ID.
- [ ] Update `tradies.auth_user_id` and `tradie_auth_methods.provider_id` to the new IDs.
- [ ] Email/password users: send a "reset your password once" email (since the old hash cannot be retrieved).
- [ ] OTP/Google/Apple users: no reset needed, only the ID needs to match.

### Phase 4 — Update the App (mobile)
- [ ] Remove `@supabase/supabase-js` from the app. Delete `app/src/services/supabase.ts`.
- [ ] `auth.store.ts`: every `supabase.auth.*` call becomes a call to our own API:
  - `sendOtp` / `verifyOtp` → `POST /auth/otp/*` (route already exists).
  - `refreshSession` → `POST /auth/refresh`.
  - `logout` → `POST /auth/logout`.
- [ ] Keep the native Google/Apple SDK to get the id_token, and still send it to `POST /auth/oauth/callback` as before.
- [ ] Remove `supabaseUrl` / `supabaseAnonKey` from `app/src/constants/config.ts`.

### Phase 5 — Cleanup
- [ ] Remove `@supabase/supabase-js` from `api/package.json` and `app/package.json`.
- [ ] Delete `api/src/config/supabase.ts`.
- [ ] Remove the `SUPABASE_*` variables from `env.ts`, `.env`, `.env.example`.
- [ ] Fix the tests that still mention Supabase (`tests/unit/auth.otp.test.ts`, `integration/integrations-auth.test.ts`, `p0_onboarding_high_priority.test.ts`, `scripts/test-auth-flow.ts`).
- [ ] `grep -ri supabase` across the whole repo → must be empty.
- [ ] Update the product spec document (the note "login uses Twilio" now matches the code).

---

## 4. Safe rollout order

1. R2 (done) → the lowest risk.
2. Managed Postgres → only a URL change, easy to roll back.
3. Better Auth on **staging** → test all 4 login types thoroughly.
4. Migrate users on a copy of the DB → verify the IDs match.
5. Cut over to production during a low-traffic window. Keep Supabase enabled for a few extra days so you can roll back if needed, then cancel it.

---

## 5. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Lost email passwords | Force a one-time reset, notify users in advance |
| Mismatched user IDs → lost accounts | Mapping script, verify on a copy first |
| SMS OTP failure | Test Twilio on staging; keep a dev test number |
| Cold start if Neon is chosen | Use always-on Railway, or the Neon Scale plan |
| Old files on Supabase Storage | Copy to R2 before shutting down |

---

## 6. Cost estimate after leaving

- Database: ~$5 (Railway) to ~$15 (Neon) / month, instead of ~$25 for Supabase Pro.
- Auth: **$0** (Better Auth runs inside the API). Drops Supabase's ~$75/month "advanced" SMS fee.
- SMS: pay per Twilio message (unchanged regardless of provider).
- R2: cheap, no download (egress) fees — better than S3.

**The biggest saving is in Auth, not the Database.**
