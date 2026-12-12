# ADR-0054: Private Cloudflare R2 Media Storage with Auth-Gated Proxy & Short-Lived Invoice PDF Access

## Metadata
- **Date created:** 2026-12-11
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-api` (primary), `tradie-mate-app` (minor verification / no breaking contract change)
- **Related spec:** [ADR-0015 Scope Freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0050 Launch Screens Wiring](2026-12-10-app-launch-screens-wiring.md), [ADR-0052 Cloudflare Web & Core VPS](2026-12-11-cloudflare-web-and-core-vps.md)

---

## 1. Context & Problem to Solve

TradieMate stores highly sensitive PII, compliance records, and customer data in Cloudflare R2 (`R2_BUCKET`, default `tradiemate-docs`):
- **Tradie identity & compliance documents** (`documents/{tradieId}/{docType}/{uuid}.{ext}`): Trade Licence, Public Liability Insurance, White Card, Police Check, Workers Compensation, Other.
- **Customer signatures** (`signatures/{tradieId}/{invoiceId}/{sha256}.png`).
- **Tax invoice PDFs** (`invoices/{tradieId}/{invoiceId}.pdf`).
- *(Future)* Job site photos and expense receipts.

### Current gaps in `tradie-mate-api`
1. **Public-URL assumption in storage layer (`src/config/r2.ts`, `src/services/s3.service.ts`, `src/services/storage.service.ts`):**
   - `uploadToS3()`, `StorageService.uploadSignature()`, and `POST /documents/presign` all build and persist `r2PublicUrl(key)` (using `R2_PUBLIC_URL`).
   - If `R2_PUBLIC_URL` / Public Bucket Access is enabled on Cloudflare R2 for `tradiemate-docs`, **every trade licence, police check, customer signature, and invoice PDF becomes publicly readable to anyone holding or discovering the URL** — unacceptable for PII/ID compliance.
   - Conversely, if Public Bucket Access is disabled (as required for privacy), `r2PublicUrl(key)` returns an unreachable S3 API endpoint (`https://<account>.r2.cloudflarestorage.com/...`), causing `View PDF` and media previews to fail with `403 Forbidden`.
2. **Raw storage fields exposed in API responses:**
   - `GET /api/v1/documents` (`src/routes/documents/index.ts:256`) returns full `trade_documents` rows including raw `storageUrl`, `storagePath`, and `ocrPayload`.
   - `POST /api/v1/documents/upload` and `POST /api/v1/documents/:id/complete` return `fileUrl: storageUrl`.
   - `PATCH /api/v1/invoices/:id/signature` and `PATCH /api/v1/invoices/:id/paid` return raw `signatureUrl`.
3. **Broken legacy invoice PDF URLs (`src/routes/invoices/index.ts:16`):**
   - `getInvoicePdf()` returns `invoice.pdfUrl` verbatim if non-null, so legacy/seed rows with `file:///docs/invoices/...` (e.g. `INV-0002` in production Neon) permanently fail to open on mobile instead of regenerating cleanly into R2.
   - `getSignedS3Url()` already exists in `src/services/s3.service.ts:26` but is currently unused anywhere in routes.
4. **Fail-open fallback when R2 is unconfigured:**
   - `uploadToS3()` and `getSignedS3Url()` silently return a broken relative path `/${R2_BUCKET}/${key}` when `getR2Client()` is `null` instead of failing closed in production.

### Constraints
- Must respect **ADR-0015** launch boundaries: no new product features, no new DB tables or destructive migrations, no new route groups.
- Must remain compatible with existing mobile app (`InvoiceDetailScreen.tsx` calls `GET /api/v1/invoices/:id/pdf` fresh on every tap and opens `https://` via `Linking.openURL`) and the BullMQ OCR worker (`src/queues/worker.ts` → `extractDocumentFields`).
- Must align with **ADR-0052** (preserve VPS bandwidth where practical while guaranteeing strict access control).

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Tiered Private R2 Architecture — Strict Auth-Gated Proxy for PII/Documents + Short-Lived (60s) Presigned GET for Invoice PDFs

#### 2.1. Bucket Isolation (Cloudflare R2 Infrastructure)
- **`tradiemate-docs` (`R2_BUCKET`) — 100% PRIVATE:**
  - Public Access (`r2.dev` subdomain & public Custom Domain) MUST remain **OFF**.
  - `R2_PUBLIC_URL` is **NOT** used for private objects (kept optional/deprecated for Core private bucket; if storefront public assets are enabled later, they MUST use a dedicated separate public bucket such as `R2_PUBLIC_BUCKET` + `R2_PUBLIC_URL`).
  - Only the Core API S3 credentials (`R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY`, scoped strictly to `tradiemate-docs`) can read/write objects.

#### 2.2. Three-Tier Access Model

| Tier | Asset Types | Access Mechanism | External Link Exposure |
|---|---|---|---|
| **Tier 1 — Strictly Blocked (PII & Internal)** | Compliance/ID documents (`documents/*`), customer signatures (`signatures/*`), *(future)* job photos & expense receipts | **Auth-Gated API Proxy ONLY** (`Authorization: Bearer <token>` header, never query string). Core API verifies session + ownership (`tradieId` / `orgId`), streams bytes from private R2 with `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`. | **Zero.** No public URL, no presigned GET URL ever issued. Copying any URL outside the app returns `401 Unauthorized` immediately; logout/session revocation blocks access instantly. |
| **Tier 2 — Short-Lived Invoice PDF** | Tax invoice PDFs (`invoices/*`) | **`GET /api/v1/invoices/:id/pdf`** (behind `requireAuth` + `requireOnboarded` + `orgId` tenant check): generates/fetches object from private R2 and returns a **60-second Presigned GET URL** (`getSignedS3Url(key, 60)`) with `ResponseContentType: 'application/pdf'` and `ResponseContentDisposition: 'inline; filename="INV-XXXX.pdf"'`. Response sets `Cache-Control: private, no-store`. | **Minimal (60s window only, on-demand per tap).** Allows iOS/Android `Linking.openURL` to render PDF natively without proxying PDF bandwidth or breaking existing mobile UX. *(Customer-facing invoice links, when added, will use hashed, expiring, revocable TradieMate capability tokens—never direct R2 URLs).* |
| **Tier 3 — Explicitly Public *(future/optional)*** | Public storefront photos / logos on `/p/:slug` | Separate public R2 bucket (`tradiemate-public`) | Public read by design; physically isolated from PII bucket so misconfiguration cannot leak documents. |

#### 2.3. Technical Design (Zero DB Migration)
1. **Canonical Key Storage & Backward-Compatible Resolution (`src/config/r2.ts`, `src/services/s3.service.ts`):**
   - Store canonical R2 object keys (e.g. `documents/{tradieId}/{docType}/{uuid}.pdf`, `invoices/{tradieId}/{invoiceId}.pdf`, `signatures/{tradieId}/{invoiceId}/{digest}.png`) in existing columns (`trade_documents.storage_path`, `invoices.pdf_url`, `invoices.signature_url`).
   - Add `normalizeR2Key(value: string | null | undefined): string | null`:
     - Returns `null` for `null`, empty strings, or legacy non-R2 paths (`file://...`, `/docs/...`).
     - If `value` is a full `http(s)://` R2 URL (legacy rows), extracts the object key via `r2KeyFromUrl(value)`.
     - If `value` is already a canonical relative key (`documents/...`, `invoices/...`, `signatures/...`), returns it directly (validating no `..` path traversal).
   - Add `getObjectStream(key: string)` / `getObjectBuffer(key: string)` in `src/services/s3.service.ts` returning `{ body, contentType, contentLength }` directly from private R2.
   - Update `getSignedS3Url(key, expiresIn, opts?)` to support `responseContentType` and `responseContentDisposition`, and **fail closed** in production (`503 STORAGE_UNAVAILABLE` when `getR2Client() === null`).
   - Update `downloadFromS3Url(storagePathOrUrl)` (used by BullMQ OCR worker in `src/services/textract.service.ts`) to use `normalizeR2Key()` so both bare keys and legacy URLs work transparently.

2. **Tier 1 Endpoints & Response Redaction (`src/routes/documents/index.ts`, `src/routes/invoices/index.ts`, `src/services/invoice-write.service.ts`):**
   - **`GET /api/v1/documents`:** Stop returning raw `storageUrl`, `storagePath`, and `ocrPayload`. Return explicit safe metadata columns (`id`, `docType`, `status`, `issuingAuthority`, `docNumber`, `issuedAt`, `expiresAt`, `mimeType`, `fileSizeBytes`, `verifiedAt`, `rejectionReason`, `createdAt`, `updatedAt`, plus `hasFile: Boolean(doc.storagePath)`).
   - **`POST /api/v1/documents/upload` & `POST /api/v1/documents/:id/complete`:** Store `storageUrl: null` (or canonical key in `storagePath`), queue OCR with `storagePath`, and stop returning raw R2 `fileUrl` (return `{ documentId, status, filePath: '/api/v1/documents/' + doc.id + '/file' }`).
   - **New Tier 1 stream endpoint `GET /api/v1/documents/:id/file`:**
     - Protected by `requireAuth`; enforces `eq(tradeDocuments.tradieId, request.tradie.id)` (returns `404` for missing or non-owned docs—no existence oracle).
     - Resolves key from `doc.storagePath ?? normalizeR2Key(doc.storageUrl)`.
     - Streams bytes from private R2 with headers:
       - `Content-Type: <validated allowed MIME: image/jpeg | image/png | image/webp | application/pdf>`
       - `Cache-Control: private, no-store`
       - `X-Content-Type-Options: nosniff`
       - `Content-Disposition: inline; filename="<docType><ext>"`
     - Emits structured audit log (`{ event: 'document_file_accessed', documentId, tradieId, requestId }`).
   - **New Tier 1 stream endpoint `GET /api/v1/invoices/:id/signature/file`:**
     - Protected by `requireAuth` + `requireOnboarded`; enforces `eq(invoices.orgId, orgId)`.
     - Streams PNG bytes from private R2 (or falls back to stored base64 `signatureData` if R2 key missing) with `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.
   - **`PATCH /api/v1/invoices/:id/signature` & `PATCH /api/v1/invoices/:id/paid`:** Store canonical key in `invoices.signatureUrl` and stop returning raw R2 URL in response (return `hasSignature: true` / internal path `/api/v1/invoices/:id/signature/file` while keeping `signedAt` and `status` unchanged).

3. **Tier 2 Short-Lived Invoice PDF (`src/routes/invoices/index.ts`, `src/services/pdf.service.ts`):**
   - `generateInvoicePdf()` uploads to `invoices/${tradieId}/${invoiceId}.pdf` and returns `{ storagePath }` (no public URL).
   - `getInvoicePdf(invoice, orgId)`:
     - Checks `existingKey = normalizeR2Key(invoice.pdfUrl)`.
     - If `!existingKey` (covers both never-generated invoices AND legacy broken `file:///docs/...` rows like `INV-0002`!), regenerates the PDF, uploads to R2, and saves `pdfUrl = storagePath` (the canonical key, not a URL) + `pdfGeneratedAt = new Date()`.
     - Calls `getSignedS3Url(key, 60, { responseContentType: 'application/pdf', responseContentDisposition: 'inline; filename="${safeInvoiceNumber}.pdf"' })`.
   - `GET /api/v1/invoices/:id/pdf` sets `reply.header('Cache-Control', 'private, no-store')` and returns `{ success: true, data: { pdfUrl: signedUrl, expiresIn: 60 } }`.
   - **Mobile app compatibility (`tradie-mate-app/src/screens/invoices/InvoiceDetailScreen.tsx`):**
     - Already fetches `/invoices/${invoice.id}/pdf` fresh on every tap of `View PDF` and validates `https://` before `Linking.openURL`.
     - Verify/ensure zero client-side caching of `pdfUrl` and clear user-facing error if `503 STORAGE_UNAVAILABLE` or expired link occurs.

#### Advantages
- **Maximum protection for PII/IDs:** Trade licences, police checks, and signatures can **never** be accessed outside an authenticated session, cannot leak into Safari history/URL logs, and are revoked immediately on logout.
- **Pragmatic UX for Invoice PDFs:** Existing `View PDF` flow works seamlessly on iOS/Android with a strict 60-second signed link while keeping the R2 bucket 100% private.
- **Self-healing for broken `INV-0002`:** Automatically replaces legacy `file://` `pdfUrl` values with fresh R2 objects on first request—no manual SQL backfill required.
- **Zero DB migrations & zero extra infra:** No Cloudflare Worker deployment needed at launch; if traffic scales later, Tier 1 streaming can move to a JWT-verifying Cloudflare Worker without changing the app contract.

#### Disadvantages / Trade-offs
- **VPS bandwidth for Tier 1 reads:** Document/signature views stream through the Core Fastify VPS rather than direct R2 egress. Acceptable at launch because compliance document views are low-frequency (upload once, rarely re-downloaded); can be offloaded to a Cloudflare Worker later.
- **60-second window on Invoice PDF:** A signed invoice URL remains valid for 60 seconds if copied during that window. Mitigated by short TTL (`60s`), `Cache-Control: private, no-store`, and tenant ownership verification before signing.
- **In-app document preview later:** When a document viewer is added to `tradie-mate-app`, it must fetch `/documents/:id/file` with `Authorization: Bearer` header (using `<Image source={{ uri, headers }} />` or local temp file download) rather than `Linking.openURL`.

#### Risks & Mitigations
- **Risk: Breaking existing clients expecting `storageUrl` / `fileUrl` fields.**
  - *Mitigation:* Verified via repo grep (`tradie-mate-app/src/`): `DocumentsScreen.tsx` never renders or opens `storageUrl`, and `InvoiceDetailScreen.tsx` only reads `res.data.pdfUrl` from `GET /invoices/:id/pdf` (which stays `{ success: true, data: { pdfUrl, expiresIn } }`).
- **Risk: OCR worker failing on legacy vs new rows.**
  - *Mitigation:* `normalizeR2Key()` handles both canonical keys (`documents/...`) and legacy `https://...` URLs; unit-tested for both formats plus path-traversal rejection.
- **Risk: Production misconfiguration (missing R2 env vars).**
  - *Mitigation:* Fail closed with `503 STORAGE_UNAVAILABLE` in production instead of emitting unusable local/relative URLs.
- **Risk: Presigned upload (`POST /documents/presign`) still needs R2 PUT.**
  - *Mitigation:* Presigned PUT URLs (`300s`, locked to exact `key` + `ContentType`) work natively on a **private** R2 bucket without enabling public access.

---

### Option B (Alternative considered): Presigned GET URLs for Everything (including IDs & Documents)
- **Reason for not choosing it:** Issuing presigned URLs for sensitive IDs (Police Check, Trade Licence, Driver Licence) creates bearer URLs that bypass session revocation, can leak into browser/OS history or proxy logs, and cannot be instantly blocked on logout.

### Option C (Alternative considered): Auth Proxy for Everything (including Invoice PDFs)
- **Reason for not choosing it:** Opening PDFs via `Linking.openURL()` on iOS Safari cannot attach an `Authorization` header, so proxying invoice PDFs would require adding a native PDF download + QuickLook/viewer dependency to `tradie-mate-app` right now. Keeping Invoice PDFs on a 60-second presigned GET URL delivers strong security immediately with zero mobile native-module churn, while keeping the option to move to in-app Auth Proxy later.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- `tradie-mate-app` UI layout does not change; `InvoiceDetailScreen.tsx` keeps its existing `View PDF` `Button` (`accessibilityRole="button"`, `accessibilityLabel="View PDF"`, `loading` state).
- When `GET /invoices/:id/pdf` returns `503 STORAGE_UNAVAILABLE` or a network error, `InvoiceDetailScreen` presents an explicit `Alert` (`"Could not open the PDF"` + plain-English reason) and keeps focus on the screen (already covered by `designParity.test.tsx`).

### 3.2. Keyboard & Navigation
- No new screens, modals, or navigation changes. Existing back navigation and focus order on `InvoiceDetailScreen` and `DocumentsScreen` remain unchanged.

### 3.3. Visual, Cognitive & Motor
- **Contrast & Touch Targets:** No visual/component changes; existing `@tradiemate/ui-native` controls remain ≥44–56pt with WCAG AA contrast.
- **Clear error states:** Plain Australian English error messages when storage is temporarily unavailable (`"The PDF is not available right now. Please try again shortly."`), never silently failing or opening a broken `file://` URL.
- **Reduced motion:** No new animations.

---

## 4. Verification Plan
- [x] **Unit tests (`tradie-mate-api`):** `tests/unit/r2.private-media.test.ts` (4/4 tests PASS):
  - `normalizeR2Key()` handles bare keys, legacy `r2.dev` / custom domain / S3 endpoint URLs, rejects `file://` and `..` traversal.
  - `GET /api/v1/documents` redacts raw `storageUrl`, `storagePath`, `ocrPayload` and exposes `hasFile`.
  - `GET /api/v1/documents/:id/file` returns `404` for another tradie's document, and streams bytes with `Cache-Control: private, no-store` & `X-Content-Type-Options: nosniff` for owner.
  - `GET /api/v1/invoices/:id/signature/file` enforces `orgId` tenant isolation and sets `Cache-Control: private, no-store`.
  - `GET /api/v1/invoices/:id/pdf` regenerates legacy `file://` rows (`INV-0002` case), persists canonical key (no public URL), returns 60-second presigned HTTPS URL with `Cache-Control: private, no-store`, and fails closed (`503 STORAGE_UNAVAILABLE`) if R2 is unconfigured in production.
  - OCR worker `downloadFromS3Url()` works with both bare keys and legacy URLs.
- [x] **Checks:**
  - `tradie-mate-api`: `npm run type-check` PASS, `npm test` (42 passed | 13 skipped DB integration, 214 passed | 61 skipped)
  - `tradie-mate-app`: `npm run type-check` PASS, `npm run lint` (0 errors, 27 warnings), `npm test -- --runInBand` (32/32 suites, 281/281 tests PASS)
- [ ] **Deployment checklist (for user on Dokploy / Cloudflare R2):**
  - Verify Cloudflare R2 bucket `tradiemate-docs` has **Public Access = Disabled** (no `r2.dev`, no public custom domain).
  - Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=tradiemate-docs` on Dokploy Core API; **leave `R2_PUBLIC_URL` unset** for the private bucket.
- [x] N/A Playwright Web (backend/API + existing mobile contract only).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** `Khang Vo`
- **Date approved:** `2026-12-11`
- **Notes / Attached conditions:** Approved Option A (Tier 1 auth-gated proxy for documents/signatures + Tier 2 60s presigned GET URL for invoice PDFs, zero DB migrations). Cloudflare R2 / Dokploy env configuration to be completed by user after code lands.
