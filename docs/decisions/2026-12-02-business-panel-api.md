# ADR-0035: Business Panel API — facade gateway and Native launch routes

## Metadata
- **Date created:** 2026-12-02
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `packages/contracts`, `tradie-mate-business/api`, `tradie-mate-business/db` (schema columns + migration only). No Panel UI wiring. No `tradie-mate-api` imports.
- **Related spec:** [Business Panel API skeleton](../specs/2026-12-02-business-panel-api.md), [Business Panel modules](../specs/2026-12-02-business-panel-modules.md)
- **Related decisions:** [ADR-0006 business/core boundary](2026-11-28-business-website-service-architecture.md), [ADR-0009 business init](2026-11-29-business-init.md), [ADR-0015 scope freeze](2026-11-30-scope-freeze-and-anti-over-engineering-boundaries.md), [ADR-0017 launch sequence](2026-12-01-launch-delivery-sequence.md)

---

## 1. Context & Problem to Solve

The Panel boards need a single API surface with one auth model, one error shape, and clear ownership of Native vs core data. The skeleton at `docs/specs/2026-12-02-business-panel-api.md` is DRAFT and lists open questions Q1–Q7. Sites/templates routes already exist; Enquiries, Traffic, Domains, Assets, versions/build status, and public ingest do not.

Constraints:
- ADR-0006: Business talks to core via internal APIs / contracts only — never import `tradie-mate-api`.
- ADR-0015: Enquiries, Traffic, Domain, Sites and Templates are in the approved Business website surface; Quotes, Insights, Digest, Team, Reports, Integrations, Reviews, Payments, Schedule, Customers stay design-only until separately approved.
- AGENTS.md: OpenAPI should stay aligned with contracts; Panel UI wiring is out of this ADR.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): Business API facade + Native build-order step 2 only

- **Technical description:**
  - **Q1 gateway:** Option A — Panel talks only to the Business API. Core stays private; Business adds plan checks and audit.
  - **Q2 scope:** Build Native routes first only: sites detail/versions/build status, draft concurrency (`If-Match` / `draftRevision`), assets (presigned R2 upload), domains, enquiries (list/detail/status/reply), traffic summary (+ breakdown from `traffic_events` last 90 days), and public ingest `POST /public/enquiries` + `POST /public/track`. Quotes, Insights, Digest, Team, Reports, Integrations, Reviews, Payments, Schedule, Customers are **not** built now.
  - **Q3 pagination:** Cursor (`?limit=&cursor=`, `{ items, nextCursor }`).
  - **Q4 plan flag:** Document new flag `insights` for a later Insights/Digest ADR. Do not build Insights routes or gate anything on it in this change.
  - **Q5 roles:** Follow the spec role table (`R` = owner|manager, `W` = owner|manager write, `O` = owner only). `tradie` remains blocked at the session plugin (Q7).
  - **Q6 OpenAPI:** Zod request/response schemas live in `packages/contracts`; Business API generates OpenAPI from them and serves `/docs`.
  - **Q7:** No Panel access for the `tradie` role.
  - Schema: add only columns/checks needed for these Native routes (enquiry `kind`, fixed `closed_reason` values). No new logical tables beyond what ADR-0010 already approved (`traffic_events`, `enquiry_photos`, etc.).
  - CORS: add `DELETE` (and `PATCH` only if a route needs it) for domain/asset deletes.
  - Auth: existing core `POST /internal/sessions/resolve` via `SessionVerifier`; cookie/bearer + `X-Expected-Profile-Id` on writes.

- **Advantages:** Matches ADR-0006; ships in-scope website Panel data without widening ADR-0015; one origin/CORS/error shape for the Panel.
- **Disadvantages / Trade-offs:** Facade hop for later core data; Native-only now means Overview money/schedule still sample data in the Panel.
- **Risks & mitigations:** R2/SMS/Cloudflare not fully available in tests — inject signers/clients; rate-limit public routes in-process or Redis; tenant isolation proven with cross-org tests.

### Option B (Alternative considered): Panel calls core directly for Customers/Schedule/Payments

- **Reason for not choosing it:** Two origins/CORS; core public routes are per-tradie, so owners cannot see crew data org-wide. Rejected by the spec default (Q1 = A).

---

## 3. Pre-Decision Human Accessibility & UX Audit

**N/A — Backend/API only.** This ADR changes Business API routes, contracts, and DB columns. It does not modify Panel UI, web, or mobile interactions. No accessibility surface changes in this change; Panel wiring remains sample data under a later ADR.

---

## 4. Verification Plan
- [x] `npm run type-check` in `packages/contracts` and `tradie-mate-business/api` (and db schema if touched).
- [x] `npm test` in `tradie-mate-business/api` (happy path, 401, 403, 404, validation, cross-tenant denial).
- [x] `npm run check:migrations`.
- [x] Local curl: `/health`, `/docs`, and one authenticated Native route + one public route.
- [x] N/A for browser Accessibility Tree (no UI change).

---

## 5. Human Sign-off
- **Decision:** `APPROVED`
- **Approver:** project owner
- **Date approved:** `2026-12-02`
- **Notes / Attached conditions:** Approved in chat. Scope locked to Native build-order step 2 of the Panel API spec; do not wire the Panel UI; do not build Facade core routes in this change.
