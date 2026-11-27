# AGENTS.md

> **Central Vendor-Agnostic Agent Constitution** — Áp dụng cho mọi AI coding agent (Claude Code, Cursor, Antigravity, Windsurf, Cline, Codex...) làm việc trên repository này.

---

## 1. Tổng quan Workspace & Tech Stack

Repository `tradie-mate` là một monorepo đa nền tảng gồm:
- `tradie-mate-web` — Web app (Next.js 16 + React 19 + Tailwind CSS v4 + TanStack Query + Mapbox GL). Tuân thủ Design System v2 tại `docs/web_design_system_v2_spec.md` và `docs/TradieMate_Design_System.html`.
- `tradie-mate-app` — Mobile app (React Native 0.85 + React 19 + React Navigation v7 + Zustand + WatermelonDB + i18next).
- `tradie-mate-api` — Backend API (Fastify v5 + TypeScript + Drizzle ORM + PostgreSQL 16 + Redis + BullMQ).
- `packages/ui` (`@tradiemate/ui`) & `packages/domain` (`@tradiemate/domain`) — Thư viện UI components/tokens dùng chung và domain types.
- `docs/specs/` — Đặc tả tính năng (Feature Specs).
- `docs/decisions/` — Bản ghi quyết định kiến trúc & kiểm tra Human Accessibility (`0000-template.md`).

---

## 2. Quy trình bắt buộc 3 giai đoạn (Mandatory 3-Stage Workflow)

Mọi agent BẮT BUỘC tuân thủ nghiêm ngặt quy trình 3 giai đoạn sau cho mọi yêu cầu phát triển tính năng mới, thay đổi kiến trúc, hoặc chỉnh sửa luồng UI/UX:

### Giai đoạn 1: Context Grounding (Đọc ngữ cảnh trước khi đề xuất)
1. Trước khi thiết kế giải pháp hoặc đề xuất thay đổi, luôn kiểm tra:
   - Toàn bộ tài liệu liên quan trong `docs/specs/`
   - Các quyết định trước đó trong `docs/decisions/` (đặc biệt các file có `STATUS: APPROVED`)
   - Tài liệu thiết kế / hệ thống liên quan (`docs/web_design_system_v2_spec.md`, `docs/implementation_breakdown/`) nếu tác động tới UI/UX hoặc luồng nghiệp vụ.
2. Đảm bảo giải pháp mới nhất quán với các quyết định kiến trúc, design tokens và quy ước accessibility đã chốt.

### Giai đoạn 2: Pre-Decision Gate (Chặn viết code sớm)
1. **DỪNG trước khi code:** Trước khi viết bất kỳ dòng code triển khai nào cho tính năng mới hoặc sửa đổi luồng UI/UX/kiến trúc, agent **BẮT BUỘC** tạo một file ADR mới tại:
   ```text
   docs/decisions/YYYY-MM-DD-<ten-quyet-dinh>.md
   ```
   dựa trên mẫu chuẩn `docs/decisions/0000-template.md`.
2. Phân tích đầy đủ:
   - Bối cảnh, phương án đề xuất & trade-offs kỹ thuật.
   - **Pre-Decision Human Accessibility & UX Audit** (Semantics & Screen Reader, Keyboard & Navigation, Visual/Cognitive/Motor theo WCAG AA, vùng chạm tối thiểu `44x44px` / `48x48px`, `prefers-reduced-motion`) cho mọi thay đổi có giao diện/tương tác người dùng.
3. Đặt trạng thái ở đầu file là `STATUS: PENDING_HUMAN_APPROVAL`.
4. **DỪNG LẠI và hỏi ý kiến người dùng** (trình bày tóm tắt phương án, trade-offs, các điểm A11y cần lưu ý và đường dẫn file ADR). **TUYỆT ĐỐI KHÔNG** chỉnh sửa source code cho đến khi người dùng xác nhận duyệt.

*(Ngoại lệ duy nhất: sửa lỗi chính tả tài liệu, hoặc hotfix lỗi runtime rõ ràng không thay đổi kiến trúc, API contract hay luồng UI/UX — vẫn phải đảm bảo không làm suy giảm Accessibility).*

### Giai đoạn 3: Implementation & Verification (Triển khai & Kiểm chứng)
1. Chỉ sau khi người dùng xác nhận duyệt:
   - Cập nhật trạng thái trong file ADR thành `STATUS: APPROVED` và điền mục **Human Sign-off**.
   - Tiến hành viết code theo đúng phạm vi đã duyệt.
2. Kiểm chứng kỹ thuật theo workspace bị ảnh hưởng:
   - `tradie-mate-api`: `npm run type-check`, `npm test`
   - `tradie-mate-web`: `npm run type-check`, `npm run lint`, `npm run build`
   - `tradie-mate-app`: `npm run type-check`, `npm run lint`, `npm test -- --runInBand` (CI fail nếu có bất kỳ lint error nào)
3. **Kiểm chứng Accessibility thực tế trên Web:** Nếu thay đổi có giao diện web (`tradie-mate-web`) và agent có sẵn **Playwright MCP**, BẮT BUỘC mở trang liên quan và gọi tool chụp **Accessibility Tree (`browser_snapshot`)** để kiểm tra cấu trúc ARIA, roles, labels, heading hierarchy và trạng thái tương tác thực tế trước khi báo cáo hoàn thành.

---

## 3. Cursor Cloud & Workspace Environment Instructions

This repo is a multi-project workspace (see `README.md`):

- `tradie-mate-api` — Fastify v5 + TypeScript backend (the runnable product in this Linux cloud environment). Scripts in `tradie-mate-api/package.json`: `dev`, `build`, `start`, `test` (vitest), `type-check`, `db:migrate`, `db:seed`, `queue:worker`. There is no `lint` script; use `npm run type-check`.
- `tradie-mate-app` — React Native 0.85 mobile app. It cannot be run on a device/simulator in this Linux VM (no iOS/Android emulator); only `npm install`, `npm run lint`, `npm test` (jest), `npm run type-check`, and the Metro bundler (`npm start`) are usable here.

### CRITICAL: never let `psql` open its pager
The agent shell runs commands under a PTY, so interactive `psql` (e.g. `psql -c "select ..."`) can launch the `less` pager and **permanently wedge the shell session** (no further commands return). Always disable the pager when using `psql`:

- Prefer: `psql -P pager=off ...` or add `-At` for script-friendly output, or
- Export once: `export PAGER=cat` (and/or `PSQL_PAGER=cat`).

If the shell ever stops returning output, this pager wedge is the most likely cause.

### Required local services (not started by the update script)
The API needs a local **PostgreSQL** and **Redis** running before it will work end to end. Start them with:

- PostgreSQL 16: `sudo pg_ctlcluster 16 main start`
- Redis: `sudo redis-server /etc/redis/redis.conf --daemonize yes`

The dev DB role/db used by `.env` is `tradiemate`/`tradiemate` on `127.0.0.1:5432` (database `tradiemate`).

### Environment variables (`tradie-mate-api/.env`)
`src/config/env.ts` does strict Zod validation at startup and the process **exits** if any required var is missing/mal-formatted, even for features you are not testing. A working dev `.env` (gitignored) is kept on the VM. Non-obvious format rules:

- `JWT_SECRET` must be >= 32 chars; `STRIPE_SECRET_KEY` must start with `sk_`; `STRIPE_WEBHOOK_SECRET` with `whsec_`; `TWILIO_FROM_NUMBER` with `+61`.
- `DIRECT_DATABASE_URL` is **required** by `env.ts` and `drizzle.config.ts` but is missing from `.env.example` — set it to the same value as `DATABASE_URL` locally.
- `FIREBASE_PRIVATE_KEY` must be a **real, parseable** PEM RSA key (firebase-admin parses it at boot). A throwaway key from `openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048` works; store it with literal `\n` escapes inside double quotes.

### Running and migrating
From `tradie-mate-api`: `npm run db:migrate` then `npm run db:seed`, then `npm run dev` (listens on `:3000`, Swagger UI at `/docs`, health at `/health`). The BullMQ background worker is a separate process: `npm run queue:worker`. On start it registers two repeatable jobs: `licence-schedule` (02:00 Australia/Brisbane — document expiry reminders + licence registry re-checks) and `webhook-replay` (every 5 min — retries Twilio/Vapi calls saved to `raw_webhooks` when processing failed).

Server-side pushes go through `NotificationService.notifyTradie` (stores a `notifications` row, then FCM to all `fcm_tokens`); it never throws, so a push failure cannot fail the action that triggered it.

The seed creates a default test tradie "Dave Plumber" (`test@tradiemate.com`, authUserId `00000000-0000-0000-0000-000000000000`) plus a demo customer, jobs, and invoices. It degrades gracefully when Supabase Auth is unreachable (falls back to that mock auth user id).

### Authenticating to protected endpoints in dev
Route auth (`src/middleware/auth.middleware.ts`) verifies the bearer token via `supabaseAdmin.auth.getUser(token)`, i.e. it calls `${SUPABASE_URL}/auth/v1/user`. With placeholder Supabase creds this fails, so to exercise authenticated endpoints locally point `SUPABASE_URL` at a tiny local stub that returns the seeded user JSON (id `00000000-0000-0000-0000-000000000000`) for `/auth/v1/user`, then send any `Authorization: Bearer <token>`. (Note: the *other*, currently-unused middleware at `src/middleware/requireAuth.ts` instead supports a `mock-token...` bearer in development.)

### Entitlement `Date` bug (fixed)
`src/services/entitlement.service.ts` used to interpolate a JS `Date` into a raw `sql` fragment, which 500'd `POST /jobs` and invoice creation. It now uses drizzle's typed `gt(column, now)`; avoid raw `sql\`... ${date}\`` with `Date` values elsewhere.

### Mobile app (`tradie-mate-app`) known states
- `npm run type-check`, `npm test -- --runInBand` (jest) and `npm run lint` all pass; lint reports warnings only (inline styles, bitwise/`no-void`). CI fails on any lint **error**, so keep it at 0 errors.

### Migration metadata
`drizzle/meta/_journal.json` was malformed (missing `},` between entries) which silently broke `npm run db:migrate`; this has been fixed in the repo.
