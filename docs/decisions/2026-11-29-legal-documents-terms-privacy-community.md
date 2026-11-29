# ADR-0008: Legal documents — Terms & Conditions, Privacy Policy, Community Standards

## Metadata
- **Created:** 2026-11-29
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-web`, `tradie-mate-api`, `tradie-mate-app`
- **Related spec:** `docs/TradieMate — Feature Guide and Product Specification.md`

---

## 1. Context & Problem to solve

The code already has the infrastructure for legal consent but **no document content yet**:
- `tradie-mate-api/src/domain/legal.ts` defines `CURRENT_LEGAL_VERSIONS` for 3 documents: `terms`, `privacy`, `disclaimer` (current version `2026-06-02`).
- Migration `drizzle/0004_legal_consent.sql` stores `terms_accepted_at/version`, `privacy_accepted_at/version`, `disclaimer_accepted_at/version` on the `tradies` table.
- `legal.ts` notes it **must match** `tradie-mate-web/src/legal/constants.ts` — but this file **does not exist yet** (a contract mismatch between API and web).
- There is no legal route on web yet (`/legal/*`), no Terms / Privacy / Community Standards content.

The user asks for **3 documents**: Terms & Conditions, Privacy Policy, Community Standards.

**Product facts that must be reflected accurately (from the spec):**
- Software for independent tradies in Australia: managing jobs, invoices, payments. **Software only** — no vetting, no screening, no referring of tradies.
- **TradieMate does not hold money.** The customer pays the tradie directly via Stripe (Stripe Connect). No % of payments taken; revenue only from subscriptions (Free / Solo $19 founding → $29 / Team coming soon).
- Infrastructure: Better Auth (login), Managed Postgres (Neon/Railway), **Cloudflare R2** (files), **AWS Textract** (OCR reading dockets/receipts), **Stripe** (money), **Firebase FCM** (push), **Twilio** (SMS), **Google Maps** (navigation + live tracking), **Xero** (accounting sync).
- Personal data collected: name, mobile number, email, ABN, licence/insurance/White Card/police check (image/PDF), job photos, signature, **live location while tracking**, customer data entered by the tradie.
- Australian law: Privacy Act 1988 + Australian Privacy Principles (APP), Spam Act 2003 (SMS with STOP opt-out), GST 10%, tax invoices per ATO standards.
- Live location: shown only to the customer of that job, only while tracking is on, **deleted 30 days** after the job closes.
- A deleted customer is **anonymized, not hard-deleted** if an invoice still references them.
- Card/bank held by **Stripe** — TradieMate does not store card numbers / account numbers.
- The tax report has a built-in notice: "estimate, not tax advice".

---

## 2. Proposed options & Trade-offs

### Option A (Proposed): Markdown source in `docs/legal/` + shared version constants + web rendering after approval

- **Technical description:**
  1. **Source content** is 3 Markdown files in `docs/legal/`:
     - `terms-and-conditions.md`
     - `privacy-policy.md`
     - `community-standards.md`
     These are the "source of truth" for lawyer review (the spec requires lawyer review before launch).
  2. **Version sync:** create `tradie-mate-web/src/legal/constants.ts` exporting `LEGAL_VERSIONS` that **exactly matches** `CURRENT_LEGAL_VERSIONS` in `legal.ts`. Add a `community` key if we choose to bind Community Standards consent (see Decision to settle #2).
  3. **Version string:** propose **updating** from `2026-06-02` → `2026-11-29` for both `legal.ts` and `constants.ts` to match the release date of the new content (or keep it — see Decision to settle #1).
  4. **Web rendering (implementation phase after approval):** a route `tradie-mate-web/src/app/legal/[doc]/page.tsx` reads the Markdown, rendered with existing DS components (no `dangerouslySetInnerHTML` — per the saved lesson). 3 pages: `/legal/terms`, `/legal/privacy`, `/legal/community`. The landing footer links to them.
  5. **Content:** English (the product is for Australian tradies, the readers are Australians + Australian lawyers). Each document has a header: version, effective date, and a "Draft — pending Australian legal review" line.

- **Pros:**
  - Content separated from code → lawyers review Markdown easily, Git diffs are clear.
  - Patches the contract mismatch `legal.ts` ↔ `constants.ts` (web currently lacks the file).
  - 100% matches the product facts (no money held, software only, APP compliance).
  - Web renders with real React, per the lesson & Design System.

- **Cons / Trade-offs:**
  - Not yet the final lawyer document — a high-quality draft for review (the spec requires lawyer review; no agent can replace a lawyer).
  - If binding Community Standards consent, it needs an extra DB column + migration (see #2).

- **Risks & Mitigations:**
  - *Risk:* content read as legal advice. *Mitigation:* each file states clearly "draft, pending legal review", does not replace a lawyer's advice.
  - *Risk:* drift from actual behavior (e.g. claiming "data in Australia" when the region is not confirmed). *Mitigation:* use cautious wording matching the spec ("we aim to store… region to be confirmed"), do not promise what is not certain.

### Option B (Alternative considered): Write the content only in a CMS/DB, no Markdown files
- **Why not chosen:** hard for lawyers to review, not versioned in Git, drifts from the version-constant model already in the code.

---

## 3. Pre-Decision Human Accessibility & UX Audit

The content-writing part (this phase) is pure text. The **web rendering** part (implemented after approval) has an interface, so it is audited here:

### 3.1. Semantics & Screen Reader
- The legal page uses `<main>` containing `<article>`; the document title is a single `<h1>`, major sections `<h2>`, sub-sections `<h3>` — **sequential hierarchy, no skipped levels**.
- Each clause is a `<section>` with a heading; lists use `<ul>/<ol>`.
- Links in the text have clear descriptive text (not "click here"); external links (ATO, Stripe) have a label clearly stating the destination.

### 3.2. Keyboard & Navigation
- It is all reading content + links → navigate by Tab in natural reading order, with a clear `:focus-visible`.
- No modal/overlay on the static legal page. A "table of contents" (if present) is anchor links within the page, with focus jumping to the correct section.

### 3.3. Visual, Cognitive & Motor
- Uses Design System v2 color tokens meeting WCAG AA (≥ 4.5:1 for body text).
- Link and anchor targets touch ≥ `44x44px`.
- Simple language, short sentences (the audience is tradies, not lawyers) — reducing cognitive load; still keeping a definitions section.
- Static page, no animation → `prefers-reduced-motion` does not apply, no harmful motion.

---

## 4. Verification Plan
- [ ] `tradie-mate-api`: `npm run type-check`, `npm test` (after changing the version in `legal.ts` if we choose to change it).
- [ ] `tradie-mate-web`: `npm run type-check`, `npm run lint`, `npm run build` (after adding `constants.ts` + the legal routes).
- [ ] Check that `constants.ts` exactly matches `CURRENT_LEGAL_VERSIONS`.
- [ ] *(If rendering web + Playwright MCP available)* `browser_snapshot` the `/legal/privacy` page to check heading hierarchy & ARIA.

---

## 5. Decisions to settle with a human (required before coding)

1. **Version string:** change `2026-06-02` → `2026-11-29` (matching the new content date) or keep `2026-06-02`?
2. **Does Community Standards bind consent?** The DB currently has only terms/privacy/disclaimer. Choose: (a) Community Standards is a **read-only** document (no DB change), or (b) add a `community_accepted_at/version` column + a new migration + a key in constants.
3. **The "Disclaimer" already in the code** — fold the disclaimer content (no money held, software only, no tax/legal advice) **into Terms**, or keep it as a separate 4th document? (You asked for 3 documents; the disclaimer is currently the 3rd version in the code.)
4. **Language:** English (proposed, given the audience + Australian lawyers) or bilingual English/Vietnamese?

---

## 6. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** Khang Vo
- **Approval date:** 2026-11-29
- **Notes / Attached conditions:** Use the defaults — (1) version `2026-11-29`; (2) Community Standards **read-only** (no DB column added); (3) fold the disclaimer into Terms (keep the `disclaimer` version in the code pointing to the same date so the contract does not break); (4) English content. This is a draft pending Australian lawyer review before launch.
