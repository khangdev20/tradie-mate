# ADR-0055: Complete customer live tracking (commute → public track page)

## Metadata
- **Date created:** 2026-12-13
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-api | tradie-mate-web | tradie-mate-app`
- **Related spec:** `docs/TradieMate — Feature Guide and Product Specification.md` (customer tracking), [ADR-0015 scope freeze](./2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md)

---

## 1. Context & Problem to Solve
The tracking flow exists end to end (app `start-commute` → GPS batches → `GET /public/track/:token` → web `/track/[token]`), but it does not work for a real customer:

1. **No ETA.** The app never sends `etaSeconds`, so the "Estimated arrival" line never shows.
2. **The link only travels by SMS.** If the customer has no phone number or Twilio fails, nobody gets the link. The app does not show or share `trackingUrl`.
3. **No arrived / finished state.** After `end-commute` the Firestore doc is deleted, coordinates fall back to `0,0`, and the page still says "X is on the way" with an empty map.
4. **The web map is rebuilt on every poll** (the effect cleanup calls `map.remove()`), so it flashes every 10 s and re-bills a Mapbox map load. No destination marker, no route line.
5. **Security.** `POST /maps/location-batch` does not check that the job belongs to the caller or that a tracking session is active. Any onboarded tradie can overwrite another job's live location. The app also writes to Firestore directly, which depends on Firestore rules that are not in the repo.
6. **Hard-coded link domain** `https://tradiemate.com.au/track/...`, so dev and staging send production links.
7. **iOS stops tracking when the screen locks.** The geolocation library only enables `allowsBackgroundLocationUpdates` when it requests "Always" authorization, and with the current Info.plist it requests "When in use". Separately, `JobDetailScreen` calls `stopTracking()` on unmount, so leaving the screen stops GPS while the customer still sees "Live".
8. **Second commute fails.** `tracking_sessions.tradie_id` is `UNIQUE`, but `start-commute` upserts on `job_id` only. A tradie's second commute on a different job hits a unique violation (500).

Out of scope (kept as-is):
- Re-adding a panel tracking screen. ADR-0042 removed `/dashboard/track` on purpose; tradies share the link from the app.
- Hashed `customer_link_tokens` (launch sequence step 2b). This ADR keeps the current plain UUID token and its 4-hour expiry.
- An Android foreground service for background GPS (needs a new native dependency; tracked as a follow-up).

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Server owns tracking state; Postgres is the fallback store
**API**
- `POST /maps/location-batch`: validate every point (finite lat/lng in range), require an **active** `tracking_sessions` row for `(jobId, tradieId)`, and answer `409 TRACKING_NOT_ACTIVE` otherwise.
- `LocationService.writeTrackingBatch`: update `tracking_sessions` (`current_lat/lng`, `last_ping_at`). Compute ETA on the server with `MapboxService.getDrivingRoute` (already cached by geohash) **at most once every 60 s per job**, store `eta_minutes`, `eta_calculated_at`, `distance_remaining_km`, and write `etaSeconds`, `distanceRemainingMeters`, `routePolyline` to the Firestore doc. A Mapbox failure never fails the batch.
- `start-commute`: replace any previous session for this tradie or job inside one transaction (fixes the unique violation). Build the link from `WEB_APP_URL` (`/track/<token>`), falling back to `https://tradiemate.com.au` only when unset. Return `smsSent: boolean`.
- `GET /jobs/:id` (and other job responses): add computed `trackingUrl` while a token is present and unexpired, so the app can show the share button after a restart.
- `GET /public/track/:token`: report `status` from Postgres (the source of truth). Only expose the tradie's coordinates while the job is `COMMUTING` and the session is active. Read Firestore first and fall back to `tracking_sessions` so dev works without Firestore. New additive fields: `destination`, `distanceRemainingMeters`, `updatedAt`, `isStale`. `latitude`/`longitude` become nullable.

**Web `/track/[token]`**
- Create the map once; move markers on update. Add a destination marker and the route line when present; fit both points in view.
- States: on the way (live / waiting for first location / signal lost), arrived, working, completed, cancelled, not started, invalid/expired.
- Poll every 10 s while commuting, 30 s while arrived/in progress, stop when finished. Do not retry on 404/410.
- Hide the map when `NEXT_PUBLIC_MAPBOX_TOKEN` is missing; all information is also given as text.

**App**
- `startTracking`: configure iOS for background updates (`authorizationLevel: 'always'`, `enableBackgroundLocationUpdates`), be idempotent, cap the offline buffer (500 points), flush from the watch callback as well as the timer, stop on `409 TRACKING_NOT_ACTIVE`, and stop writing to Firestore from the client.
- `JobDetailScreen`: do not stop tracking on unmount; resume tracking when a `COMMUTING` job is opened; show a "Customer tracking link" row with a Share button (React Native `Share`) and whether the SMS was sent.

- **Advantages:** One writer for live location (the API), so security does not rely on unknown Firestore rules. ETA works without app changes to routing. Dev works without Firestore.
- **Trade-offs:** One extra `UPDATE tracking_sessions` per 5-second batch, and up to one Mapbox Directions call per job per minute (often a cache hit).
- **Risks & mitigations:** iOS "Always" prompt wording: iOS 13+ first shows "While using" with provisional Always, which is enough for background updates while a commute runs. Contract change on `/public/track/:token` is additive except nullable coordinates; the only consumer is `TrackPage`, updated in the same change.

### Option B (Alternative considered): App computes ETA and keeps writing to Firestore
- **Reason for not choosing it:** Keeps two writers and the unknown Firestore rules risk, and the app would call `/maps/route` every few seconds from every phone.

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Web: one `h1` holding the state sentence ("Dave is on the way", "Dave has arrived"). The status summary sits in a `role="status"` / `aria-live="polite"` region that only changes when the phase or the rounded ETA minute changes. ETA, distance and "last updated" are plain text.
- Every fact the map shows is also given as text. The map canvas gets a descriptive `aria-label`, the markers are labelled ("Dave's location", "Your address"), and a visible `<figcaption>` explains the pins and the refresh rate.
- App: the Share button has `accessibilityRole="button"`, label "Share tracking link with customer", and the SMS state is read as text.

### 3.2. Keyboard & Navigation
- Web: no new interactive elements beyond the existing Refresh button (native `<button>`, visible focus ring from the design system). The map keeps Mapbox's built-in keyboard pan/zoom; there are no overlays or focus traps.
- No overlays, no shortcuts.

### 3.3. Visual, Cognitive & Motor
- Colours use existing design tokens (`text-ink`, `text-stone`, `StatusBadge` variants) that already meet WCAG AA. State is always given as words, never colour only (badge label "Live" / "Signal lost" / "Arrived").
- Touch targets: existing `AppButton` / `Button` sizes (≥ 44 px web, 48 px app).
- `prefers-reduced-motion: reduce`: map camera moves use `duration: 0`; no other animation is added.
- Plain-language copy, e.g. "Location hasn't updated for a minute. Dave may be in a low-signal area."

### Known limits after this change
- **Android background GPS** still needs a foreground service; without it Android throttles updates when the app is in the background.
- **Multi-org tradies:** the session replace in `start-commute` runs under RLS, so it cannot see a stale session row this tradie left in another organisation. That case still hits the `tradie_id` unique constraint.
- The map, route line and fit-to-bounds were not checked in a browser because the local env has no `NEXT_PUBLIC_MAPBOX_TOKEN`.

## 4. Verification Plan
- [x] API: `npm run type-check`, `npm test` (new unit tests for location-batch ownership/active-session checks and public track states).
- [x] Web: `npm run type-check`, `npm run lint`, `npm run build`.
- [x] App: `npm run type-check`, `npm run lint` (0 errors), `npm test -- --runInBand`.
- [x] Playwright `browser_snapshot` of `/track/<token>` against a local API.

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Repository owner (chat instruction)
- **Date approved:** 2026-12-13
- **Notes / Attached conditions:** Approved by direct instruction in chat ("sửa ngay bằng 1 long run luôn nhé, sửa trực tiếp ở dev") after reviewing the gap list; this document records the decisions taken. Work lands on the `dev` branch.
