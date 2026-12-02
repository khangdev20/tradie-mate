# ADR-0020: Complete the mobile sign-in flow (one Sign in screen, 3-step Sign up, password reset, login limits)

## Metadata

- **Date created:** 2026-12-01
- **Status:** `STATUS: APPROVED` <!-- Valid values: PENDING_HUMAN_APPROVAL | APPROVED | REJECTED -->
- **Scope of impact:** `tradie-mate-api` (`routes/auth`, `config/auth.ts`, new `services/email.service.ts` and `services/auth-login-limiter.ts`), `tradie-mate-app` (`screens/auth`, `store/auth.store.ts`, `app/navigation`, link config in app config, i18n), `tradie-mate-web` (one new page, `/reset-password`, plus the two `.well-known` files). No database change. `docs/specs/2026-11-30-auth-flow.md` (reset link lifetime wording, after approval).
- **Related design:** canvas boards `App · Sign in`, `Create your account`, `Verify code`, `Reset your password`, `New password` (light and dark) — `docs/design/SignIn.dc.html`, `SignUp.dc.html`, `Verify.dc.html`, `ForgotPassword.dc.html`, `NewPassword.dc.html`
- **Related decisions:** [auth flow spec](../specs/2026-11-30-auth-flow.md), [ADR-0012 auth hardening](2026-11-30-auth-step-1-hardening.md), [ADR-0013 session profiles](2026-11-30-auth-step-2-session-profiles.md), [ADR-0016 panel sign-in](2026-11-30-auth-step-3-business-panel-sign-in.md), [ADR-0017 delivery sequence](2026-12-01-launch-delivery-sequence.md), [ADR-0019 web sign-in](2026-12-01-web-sign-in-design-system.md) (§2 point 4 is amended: see §2.7), [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md)

---

## 1. Context & Problem to Solve

The sign-in screens were redesigned on the canvas. The mobile code still follows the old design, and one flow in it does not work at all. What the code does today (read from the repository, not from the spec):

- **Sign in screen.** `Login` shows "Continue with Phone Number", Google, Apple, and hides email and password behind "More options". Phone sign-in then needs a second screen (`Phone`) before `OTP`. The board puts Mobile and Email as two tabs on one screen, with Apple and Google below.
- **Forgot password sends nothing.** `POST /auth/email/forgot-password` calls Better Auth `/request-password-reset` with `redirectTo: tradiemate://auth/reset-password`. But `config/auth.ts` has no `sendResetPassword`, and the API has no email package or sender. The screen tells the tradie "we've sent a password reset link" and no email leaves the server. The `ResetPassword` route exists in `AuthStackParamList` only: there is no screen, no navigator entry, no handler, no app URL scheme and no link config.
- **Sign up is two unrelated paths.** Phone sign-up (`/auth/otp/*`) and email sign-up (`/auth/email/register`) create two different accounts. The new board collects name and email, then mobile, then a password, and then verifies the mobile by code. Today `/auth/otp/verify` always signs in or creates a phone user, so it cannot verify a number for an email account.
- **Password rules live only in the client.** The board's rules are 8+ characters, a number or symbol, and not the email. The server accepts any password Better Auth allows.
- **Email login has no lockout.** Every failure maps to `401 INVALID_CREDENTIALS`. The board shows "Too many tries. Wait 15 minutes". Only Better Auth's default per-route limit exists.
- **Reset link lifetime disagrees.** The spec says 1 hour. The `New password` board says 30 minutes ("Reset links last 30 minutes and work once").

**Constraints**

- No new tables (ADR-0015). The columns this needs already exist: `user.phone_number`, `user.phone_number_verified`, `tradies.onboarding_status` (`PHONE_PENDING`, `PHONE_VERIFIED`).
- Apps already in the stores must keep working: no existing endpoint changes shape in a breaking way.
- ADR-0017 phase 1 (staging verification of auth and the C1 backfill) comes first. This work can be built on `dev` now but must not be released before that gate.
- Unchanged and out of scope: `TradeType`, `ABN`, `DocumentUpload`, `Welcome`, `Readiness`, `PayoutSetup`, email verification, step-up, adding or removing sign-in methods (spec step 5), biometric unlock, and dark mode in the app (the app pins `ThemeProvider scheme="light"`; the dark boards stay as design only).

---

## 2. Proposed Options & Trade-offs

### Option A (proposed): follow the boards, fix the API gaps behind them

#### 2.1 App screens

| Screen (route) | Change |
|---|---|
| **Sign in** (`Login`; replaces `Login` + `Phone`) | Board `App · Sign in`. A two-option toggle (Mobile / Email) on one screen. **Mobile:** `+61` field, "Text me a code" → `POST /auth/otp/send` → `OTP`. **Email:** email, password with Show/Hide, "Forgot password?", "Sign in". Below: "or continue with" Apple and Google. Apple shows on iOS only; on Android, Google takes the full width. Footer: the "never takes a cut" line, "Create account", Terms, Privacy. The last tab used is remembered in MMKV (not secret). `PhoneScreen` and the `Phone` route are deleted once a search shows no caller. |
| **Verify code** (`OTP`) | Logic stays (6 digits, 30 s resend). It gets a `mode` param: `signIn` (today) or `attachPhone` (new, used by sign up). |
| **Create account** (`Register`) | Board `Create your account`: step 1 name and email, step 2 mobile, step 3 password with the three-rule level meter. Last step calls `POST /auth/email/register` with `name`, `email`, `phone`, `password`, then opens `OTP` in `attachPhone` mode. Trade type is no longer sent here; the existing `TradeType` screen after verification sets it. |
| **Reset your password** (`ForgotPassword`) | Board layout. Sent state "Check your inbox" with a 30 s resend countdown. The board's "I've got the link" button is a prototype shortcut; in the app it is "Back to sign in". |
| **New password** (`ResetPassword`, new) | Opens from the email link with a `token`. One field plus the level meter. On success it shows the check icon and a **Sign in** button. It does not sign the tradie in, because a reset revokes every session (§2.3). An invalid or expired token shows "This link has run out" with "Send a new link". |

The level meter is one shared component (`PasswordLevel`) used by Create account and New password. It shows the three rules as text as well as colour.

#### 2.2 Sign up order and the phone check

1. Step 3 sends the whole form once. The server creates the email and password account, returns a session, and sets `onboarding_status = PHONE_PENDING`. It does **not** store the phone yet.
2. The app asks `POST /auth/otp/send` for that number. Because a session is present, the server treats this as "attach": it refuses with `409 PHONE_EXISTS` when another account already has the number verified.
3. `POST /auth/otp/verify` with a session attaches the verified number to that account (Better Auth `updatePhoneNumber`), copies it to `tradies.phone`, and sets `PHONE_VERIFIED`. Without a session both endpoints behave exactly as today.
4. If the app is closed between steps 1 and 3, the session has `PHONE_PENDING`. The existing `resumeStep` logic reopens a "Verify your mobile" screen that asks for the number again. Nothing is stored for an unverified number, so there is nothing to clean up.
5. Registration pre-checks both `EMAIL_EXISTS` and `PHONE_EXISTS`, so the tradie finds out before the code is sent.

The exact behaviour of `updatePhoneNumber` in `better-auth ^1.7.28` is confirmed in the API pull request before anything depends on it. If it does not behave as described, the handler verifies through `/phone-number/verify` and updates the rows itself in one transaction. The endpoints and the app do not change either way.

#### 2.3 API changes

| Endpoint | Change |
|---|---|
| `POST /auth/email/register` | Body gains `phone` (optional for old builds, always sent by the new app) and `name`. Applies the server password rules (§2.4). Adds `409 PHONE_EXISTS` next to `409 EMAIL_EXISTS`. Reply stays `201` with the session, now `PHONE_PENDING`. |
| `POST /auth/otp/send`, `/auth/otp/verify` | With a session: attach mode (§2.2). Without: unchanged, including the existing phone and IP limits. |
| `POST /auth/email/forgot-password` | Always answers 200 with the same body. Now actually sends: `emailAndPassword.sendResetPassword` calls the email sender (§2.5). Limits: 3 per email and 10 per IP per hour (Redis, same pattern as the OTP limiter). Fixes the link to `https://<WEB_APP_URL>/reset-password?token=…`, valid 30 minutes, single use. |
| `POST /auth/email/reset-password` (new) | `{ token, password }` → Better Auth `/reset-password`. `revokeSessionsOnPasswordReset: true`. Errors: `400 RESET_TOKEN_INVALID` (expired, used or unknown, one code), `422 WEAK_PASSWORD`, `429 RATE_LIMITED`. Limited per IP. |
| `POST /auth/email/login` | New limiter: 5 failures per email in 15 minutes, plus 20 per IP. Over the limit: `429 RATE_LIMITED` with `Retry-After`. A success clears the email counter. A wrong password for an unknown email still gives `401 INVALID_CREDENTIALS`, the same as a known one. If Redis is down the route fails closed with `503 AUTH_UNAVAILABLE`, as the OTP route does. |
| `POST /auth/social` | Unchanged. |

#### 2.4 Password rules (server is the source of truth)

One function `checkPassword(password, email)` returns the failed rules: at least 8 characters, contains a number or symbol, and is not the email or the part before `@` (case-insensitive). Register and reset both call it. The app shows the same three rules live, but only the server decides.

#### 2.5 Email sender

`services/email.service.ts` exposes `send({ to, subject, text, html })` over a driver chosen by `EMAIL_DRIVER`. One interface, several backends — pick per environment without changing call sites:

- `ses`: Amazon SES in `ap-southeast-2` (default for AU staging/production when using AWS already in the stack; Privacy Act–friendly region). Needs SPF, DKIM and DMARC on the sending domain before staging can send.
- `smtp`: generic SMTP (`EMAIL_SMTP_URL` or host/port/user/pass). For local mail catchers (Mailhog/Mailpit) and any provider that only exposes SMTP.
- `resend`: Resend HTTP API (`EMAIL_RESEND_API_KEY`). Optional path when SES is not available in that environment.
- `console`: prints the message locally. The service refuses to start with this driver when `NODE_ENV=production`.

Shared settings: `EMAIL_FROM` (required for every non-console driver). Driver-specific env (validated in `config/env.ts` only when that driver is selected):

| Driver | Env |
| --- | --- |
| `ses` | `AWS_REGION` (default `ap-southeast-2`), `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (or the usual AWS credential chain on the host) |
| `smtp` | `EMAIL_SMTP_URL` **or** `EMAIL_SMTP_HOST` + `EMAIL_SMTP_PORT` + optional `EMAIL_SMTP_USER` / `EMAIL_SMTP_PASS` |
| `resend` | `EMAIL_RESEND_API_KEY` |
| `console` | none |

The API never logs a reset link or token in any non-console driver. One template exists in this ADR: the reset email, plain text first, one button, the 30 minute note and "If you didn't ask for this, ignore it."

#### 2.6 The link: HTTPS, opened by the app when installed

The email link is an HTTPS URL on the official site. This avoids two problems with `tradiemate://`: many mail apps do not make custom schemes tappable, and any app can claim a custom scheme.

- **App installed:** iOS universal links and Android app links open the app on `ResetPassword`. The app config gains the `tradiemate` scheme (dev builds and fallback), `applinks:<web domain>`, and an Android intent filter with `autoVerify` limited to `/reset-password`. The web app serves `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` with that single path.
- **App not installed, or on a laptop:** the same URL shows a small web page with the same field, rules and error states, built from the ADR-0019 components. It calls the same endpoint.
- The screen reads the token and then clears it from the navigation params. It is never logged or stored.

#### 2.7 Web follow-up (amends ADR-0019 §2 point 4)

ADR-0019 left the "Forgot your password?" link off the web sign-in page until a reset page existed. This ADR adds that page, so the link is added to the web sign-in at the same time (one line plus the route). No other part of ADR-0019 changes.

#### 2.8 Build and release order

| PR | Contents | Tests |
|---|---|---|
| 1. API | Email service, password rules, login limiter, reset route, register with phone, attach mode | Unit tests for limiter windows, rules, constant-time-looking replies, attach and `PHONE_EXISTS`; route tests with the console driver |
| 2. App | New `Login`, `Register`, `ForgotPassword`, `ResetPassword`, `OTP` modes, store methods, link config, i18n (every locale the app ships), deletion of `Phone` | Store tests for each error code; component tests for the toggle and the level meter |
| 3. Web | `/reset-password` page, sign-in link, two `.well-known` files | Type-check, lint, build; page states |

PR 1 deploys to staging first. PR 2 ships in an internal build only after PR 1 is live there. Old app builds keep working throughout, because no existing field is removed or renamed. Release waits for the ADR-0017 phase-1 gate.

**Advantages**

- Matches the approved designs: one screen, fewer taps, and a reset that works end to end.
- Closes a silent failure (reset says "sent" and nothing is sent) and a missing lockout.
- No schema change and no break for installed apps.

**Disadvantages / trade-offs**

- Sign-up tells a visitor whether an email or number already has an account (`EMAIL_EXISTS`, `PHONE_EXISTS`). Forgot password and sign-in do not. This is the usual price of a clear sign-up and the lookups are rate limited.
- Universal and app links need the web domain, the two `.well-known` files and a store build to test. They cannot be fully checked on a simulator.
- A reset signs the tradie out on every device, so a stolen session cannot survive it, at the cost of one extra sign-in.
- The email domain setup (SPF, DKIM, DMARC) is outside the repository and gates staging.

**Risks & mitigation**

| Risk | Mitigation |
|---|---|
| `updatePhoneNumber` does not behave as expected in the installed Better Auth | Check first in PR 1; fall back to our own transaction (§2.2); no interface change |
| Reset email lands in spam | DKIM and DMARC before staging; plain text part; the screen says "check spam" and offers resend after 30 s |
| Someone enumerates numbers through sign-up | Per-IP register limit, same 429 shape; no hint at sign-in or forgot password |
| A reset email is sent for an email that has no password (Google or Apple only) | Allowed: it lets that tradie add a password. The reply to the caller is the same either way |
| Lockout used to block a real tradie (someone types their email wrongly 5 times) | Counted per email, 15 minutes, and a phone sign-in is always available |
| Link opens the web page instead of the app | The page works on its own, so the reset still completes |

### Option B (alternative considered): keep the current screens and fix only the reset

- **Why not chosen:** it leaves the phone tradie with two screens before a code, hides email sign-in, and keeps sign up as two accounts. It would also have to be redone to match the new boards.

### Option C (alternative considered): reset by phone code instead of email

- **Why not chosen:** Better Auth's phone reset path is disabled on purpose (`config/auth.ts`), and the boards and the spec both use an email link. A tradie who signed up with an email can still reach it.

### Option D (alternative considered): keep `tradiemate://auth/reset-password` as the only link

- **Why not chosen:** custom schemes are not reliably tappable in mail apps, can be claimed by another app, and fail with no fallback when the app is missing.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader

- Each screen has one heading (`accessibilityRole="header"`): "Sign in", "Let's set you up", "Your mobile", "Pick a password", "Forgot it? No worries.", "New password".
- The Mobile / Email toggle is a radio group: each option has `accessibilityRole="radio"` and `accessibilityState={{ checked }}`, with the group labelled "Sign in with".
- Every field has a visible label bound to its input, not a placeholder. Errors are announced once (`accessibilityLiveRegion="polite"`) and tied to their field. The sending and signing-in states announce "Signing in…" and "Sending…".
- The level meter exposes its value as text: "Password strength: nearly level, 2 of 3 rules met". The three rule chips read as "8 or more characters, met". Decorative shapes (receipt slip, hero grid, PAID stamp) are hidden from screen readers.
- Input hints for the keyboard and autofill: `+61` field `keyboardType="phone-pad"`, `textContentType="telephoneNumber"`, `autoComplete="tel-national"`; email `emailAddress`/`username`; password `password`; new and reset password `newPassword`, so password managers offer to save and generate.

### 3.2. Keyboard & Navigation

- Focus order follows the screen: toggle, fields, submit, then Apple and Google, then footer links. After switching tabs, focus moves to the first field. After a failed submit it moves to the first field with an error. After the reset succeeds it moves to the heading.
- Return key: next field, then submit on the last. Back goes up one step in Create account without losing the entries.
- The reset link opens `ResetPassword` directly; back from there goes to Sign in, never to a half-finished screen.

### 3.3. Visual, Cognitive & Motor

- Touch targets are at least 44 pt: toggle options, fields (56 pt on the board), buttons, "Show/Hide", and the footer links. Text respects Dynamic Type up to 200% without clipping; the hero shrinks first.
- Colour is never the only signal: the meter, rule chips and errors carry text. Contrast follows the design tokens already audited in ADR-0019 for the web (muted text 4.5:1, error `#A32B2A` on `#FCEBEB`, white on `#2E6B45`).
- The level meter animates only the marker, and not at all when "Reduce Motion" is on.
- Plain, specific messages: "That password doesn't match this email." and "Enter an Australian mobile, like 0412 345 678." Lockout and rate-limit messages state the wait ("Try again in 14 minutes"), taken from `Retry-After`.
- Offline: sign-in needs the network. The screen shows "No connection. You can keep working on jobs you already have." Tradies already signed in are not affected, and an expired session never wipes the offline queue (spec, Offline).

---

## 4. Verification Plan

- [x] API: unit and route tests pass in `tradie-mate-api` for the limiter (5 failures, then 429 with `Retry-After`; success clears), password rules, reset (valid, used, expired and unknown tokens all give `RESET_TOKEN_INVALID`), register with phone (`EMAIL_EXISTS`, `PHONE_EXISTS`), and attach mode. Tests must be run on the Mac: the VM cannot run them.
- [ ] A reset email is received on staging with the correct HTTPS link; the link works once and not after 30 minutes; every session of that account is signed out afterwards.
- [ ] Forgot password gives the same reply and about the same time for an existing and an unknown email.
- [ ] The staging logs and the error tracker contain no reset token, link, OTP code or password.
- [x] App: type-check, lint and unit tests pass. The Sign in toggle, tab memory, Android without Apple, and every error state (invalid mobile, wrong code, rate limited, wrong password, locked, offline) match the boards.
- [ ] Sign up end to end on a real iPhone and an Android phone: name and email, mobile, password, code, then `TradeType`. Close the app after the password step and confirm it reopens at "Verify your mobile".
- [ ] Universal link and app link open `ResetPassword` with the app installed; the web page completes the reset without it.
- [ ] VoiceOver and TalkBack pass on all five screens; Dynamic Type at 200%; Reduce Motion on.
- [ ] A build from the previous app release still signs in by phone, Google, Apple and email against the new API.
- [x] `PhoneScreen` and the `Phone` route are gone and a search finds no reference.
- [x] The auth spec reset link lifetime reads 30 minutes; ADR-0019's forgot-password note points to this ADR.
- [x] Web: `/forgot-password`, `/reset-password`, sign-in link, and `.well-known` routes type-check, lint, and build.

---

## 5. Human Sign-off

Please confirm or change each of these. They are choices only you can make:

1. **Reset link:** HTTPS link opened by the app, with the web page as a fallback (§2.6). Alternative: custom scheme only (Option D).
2. **Email provider:** Provider-neutral `EMAIL_DRIVER` with **`ses`** (Amazon SES `ap-southeast-2`), **`smtp`**, **`resend`**, and **`console`** (local only) (§2.5). Confirmed direction from product: support SES + SMTP + Resend, not SES-only.
3. **Sign up reveals "email already used" and "number already used"** (§2.3, rate limited).
4. **Reset link lasts 30 minutes** (the board) instead of the spec's 1 hour.
5. **A reset does not sign the tradie in**; they sign in with the new password.

- **Decision:** `APPROVED`
- **Approver:** Product owner (chat sign-off)
- **Date:** 2026-12-01
- **Notes / conditions:**
  - All five Human Sign-off items confirmed (HTTPS reset + web fallback; multi-driver email `ses` | `smtp` | `resend` | `console`; sign-up reveals EMAIL_EXISTS / PHONE_EXISTS with rate limits; 30-minute reset link; reset does not auto sign-in).
