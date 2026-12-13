# ADR-0056: Wire the web tradie sign-up wizard (`/join`) to Core

## Metadata
- **Date created:** 2026-12-13
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-web | tradie-mate-api`
- **Related spec:** `docs/specs/2026-11-30-auth-flow.md`, [ADR-0020 mobile sign-in](./2026-12-01-mobile-sign-in-flow-completion.md), [ADR-0019 web sign-in](./2026-12-01-web-sign-in-design-system.md)

---

## 1. Context & Problem to Solve
`tradie-mate-web/app/join/JoinWizard.tsx` is a prototype: clicking through all four steps creates nothing. Real onboarding only exists in the mobile app. Core already has every endpoint the wizard needs:

| Step | Endpoint (existing) |
|---|---|
| Create your account | `POST /api/auth/phone-number/send-otp`, `POST /api/auth/phone-number/verify` (Better Auth, session cookie) |
| Resume | `GET /api/v1/onboarding/status` |
| Your business | `POST /api/v1/onboarding/abn/validate`, `POST /api/v1/onboarding/profile` |
| Licences and insurance | `POST /api/v1/documents/upload` (multipart, ADR-0054 private R2) |
| Get paid | `POST /api/v1/earnings/connect-onboarding` (Stripe Connect link) |

Blocker: CORS on every non-`/api/auth/*` route is `origin: '*'` without credentials, so the browser cannot send the session cookie from the web origin to `/api/v1/onboarding/*`, `/api/v1/documents/*` or `/api/v1/earnings/connect-onboarding`.

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Browser calls Core directly with the session cookie
- **API:** Extend the CORS delegator so a small allow-list of paths (`/api/v1/onboarding/`, `/api/v1/documents/upload`, `/api/v1/earnings/connect-onboarding`) answers with `origin: authWebOrigins, credentials: true`. Everything else keeps `origin: '*'`. `authenticate()` already rejects unsafe cookie requests from origins outside `authWebOrigins` (`FORBIDDEN_ORIGIN`), so CSRF protection is unchanged.
- **Web wizard** (same four steps and design-system components as the prototype):
  1. *Create your account*: first name, last name, email, Australian mobile → send code → enter code → verified session. Reuses the sign-in form's mobile normalisation, 429 `Retry-After` handling and error copy. On mount, `GET /onboarding/status`; an already-onboarded user is sent to the done screen with "Open your dashboard".
  2. *Your business*: trade (chips mapped to the `trade_type` enum), business name, ABN (validated on blur/continue via ABR; ABR outage shows the amber "we'll check it later" notice instead of blocking), public liability yes/no, consent to Terms/Privacy/Disclaimer (current versions `2026-11-29`, same as the app) → `POST /onboarding/profile`.
  3. *Licences and insurance*: real file pickers per document (`TRADE_LICENCE`, `PUBLIC_LIABILITY_INSURANCE`, `WHITE_CARD`), JPEG/PNG/WEBP/PDF up to 20 MB, uploaded one by one. Optional: "Skip for now".
  4. *Get paid*: "Connect Stripe" → redirect to the returned Stripe URL; "Set up later" finishes.
  - Done: "Open your dashboard" (Business Panel origin) and "Get the app".
- **Config:** Core URL from the existing `signInConfig()` (`CORE_AUTH_URL` → `coreApiUrl`), passed from the server page to the client wizard, so no new env var.
- **Advantages:** No new endpoints; same contracts as the app; small CORS change.
- **Trade-offs:** A credentialed CORS allow-list must be maintained when new browser-called paths are added.
- **Risks & mitigations:** CORS scope creep → explicit path prefix list with a unit test.

### Option B (Alternative considered): Next.js route handlers proxy Core same-origin
- **Reason for not choosing it:** Duplicates every endpoint, has to forward cookies and client IP for rate limiting, and adds a hop for 20 MB uploads.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- One `<form>` per step with a visible `<label>` for every field; the step title is the `h2` under the page `h1`. `ProgressSteps` announces "Step N of 4".
- Errors are tied to fields with `aria-describedby` and also summarised in a `role="alert"` region; progress ("Sending code…", "Uploading…") in `role="status"`.
- Upload rows expose the file name and state as text ("Uploaded", "Upload failed, try again").

### 3.2. Keyboard & Navigation
- Enter submits the current step; Back is a real button. Focus moves to the step heading on step change and to the code field after the SMS is sent, matching the sign-in form.
- File inputs are native `<input type="file">` behind a labelled button; no overlays or traps.

### 3.3. Visual, Cognitive & Motor
- Existing `components/ds` tokens (WCAG AA). Errors use text + icon, never colour only.
- Touch targets ≥ 44 px (`Button size="lg"`, chip group).
- No new animation; `prefers-reduced-motion` unaffected.
- Copy stays short and practical ("We sent a code to 0412 345 678").

## 4. Verification Plan
- [x] API: `npm run type-check`, `npm test` (CORS allow-list test).
- [x] Web: `npm run type-check`, `npm run lint`, `npm run build`.
- [x] Playwright `browser_snapshot` of `/join` steps.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Repository owner (chat instruction)
- **Date approved:** 2026-12-13
- **Notes / Attached conditions:** Approved by direct instruction in chat ("sửa ngay bằng 1 long run luôn nhé, sửa trực tiếp ở dev"); this document records the decisions taken. Work lands on the `dev` branch.
