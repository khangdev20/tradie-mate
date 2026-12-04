# Business Panel: Editor wiring (draft, publish, versions, assets)

Status: APPROVED 2026-12-05 as design only; not built in this round (see [ADR-0043](../decisions/2026-12-05-panel-editor-wiring.md))
Date: 2026-12-05
Scope: `/edit-site` in `tradie-mate-business/panel`, the sites and assets routes in `tradie-mate-business/api`, `packages/contracts`.
Related: ADR-0019 (template packs in Puck), the Puck editor ADR (2026-11-29), ADR-0035, ADR-0039, ADR-0015

## 1. Where things stand (checked 2026-12-05)

The editor and the API describe two different websites.

| | Panel editor today | API and published site today |
|---|---|---|
| Shape | Puck data: 8 pages, 27 block types, 12 template packs | `SiteDocument` v2: one page, a `layout` list, content for hero, price list, emergency bar |
| Templates | 12 packs bundled in the Panel | 3 seeded templates (`clean`, `photo-first`, `local-services`), hero only |
| Editable | Variant and tone per block. **No text fields** | Hero text, prices, phone, brand colour, button shape |
| Rendered when published | n/a | **Hero only** (`packages/site-sections`) |
| Saved | `localStorage` | `PUT /v1/sites/:id/draft` |

ADR-0019 approved the direction (multi-page document v3, shared section components, seeded packs) and left all of it as follow-up work.

**Consequence:** the current editor must not be pointed at the draft route. The v2 schema drops unknown keys, so saving Puck pages would report success and silently delete them.

## 2. Approaches

| | What | Size | Trade-off |
|---|---|---|---|
| **A. Site details editor for v2 (recommended MVP)** | A form for what can be published today: hero headline, subline, call button, brand colour, button shape, template (3), draft, publish, versions, restore | M | Small and honest: what is edited is what is published. The 27-block canvas stays a labelled sample |
| B. Full multi-page editor | `SiteDocument` v3, 27 components in `site-sections`, multi-page render, seed 12 packs, then wire Puck | Several L | Matches the design. Large, and Quotes, Tax report, Expenses and Customers come first (ADR-0015 B8) |
| C. Store raw Puck data and keep the v2 renderer | Save whatever the canvas holds | S | Rejected: published site would not match the preview |

## 3. MVP (option A)

Route: `/edit-site` shows the form and a preview of the hero rendered by the same component the published site uses. The block canvas moves behind a "Design preview (Sample data)" link and cannot publish.

### 3.1 Routes

| Action | Route | Role | Change needed |
|---|---|---|---|
| Find the site | `GET /v1/sites`, `GET /v1/sites/:id` | owner, manager | none |
| Create the first site | `POST /v1/sites` | owner, manager | slug chosen by the user; map duplicate slug to 409 (today a 500) |
| Save draft | `PUT /v1/sites/:id/draft` with `If-Match` | owner, manager | **require** `If-Match` (today optional, so a client without it overwrites) |
| Change template | `PUT /v1/sites/:id/template` with `If-Match` | owner, manager | add `If-Match`; today it replaces the layout unchecked |
| Publish | `POST /v1/sites/:id/publish` with `If-Match` and `Idempotency-Key` | owner, manager | publish the revision the user sees; a repeat returns the same version |
| Versions | `GET /v1/sites/:id/versions` | owner, manager | cursor fix (D15, ADR-0042) |
| Restore | `POST /v1/sites/:id/rollback` with `Idempotency-Key` | owner, manager | idempotency |

Schemas for each go in `packages/contracts` and are exported through `./panel`. Publish and rollback must set the site's desired version as the Phase 2 worker expects (ADR-0041); verify this against the committed code before building.

### 3.2 States

| State | Behaviour |
|---|---|
| Loading | Skeleton, `aria-busy` |
| No site | "Set up your website" with address and template |
| Plan missing | Upsell, no retry loop |
| Template not owned | Editing allowed; publish explains the template must be bought (`TEMPLATE_REQUIRED`) |
| Clean / unsaved / saving / saved | Status text in a live region; "Saved" only after the API confirms |
| Save failed or offline | Keep the typed text, show Retry, warn before leaving the page |
| Conflict | See 3.3 |
| Publishing | Confirm dialog naming the address that will change, then queued, building, live or failed; poll every 5 s and stop on a final state |
| Build failed | "The site could not be built. Your previous version is still live." Raw build errors are not shown |
| Signed out or profile changed | Existing session gate |

### 3.3 Saving and conflicts

- Autosave 2 seconds after typing stops, plus a "Save" button. One save in flight at a time; later changes wait for it.
- Each save sends `If-Match: <draftRevision>` and stores the returned revision.
- On **409** (`details.draftRevision`): stop autosave and show "This draft was changed somewhere else". The user's text stays on screen. The only action is **Load the latest draft**, which asks for confirmation because it discards the local text. There is no "overwrite theirs" button.
- On profile change (`PROFILE_CHANGED`): the existing session gate reloads; nothing is saved to the new profile.
- Publish with a stale revision returns 409 and publishes nothing.
- Nothing is written to `localStorage`.

## 4. Deferred

| Item | Why |
|---|---|
| Photo and logo upload (`/v1/sites/:id/assets`) | The v2 document has no photo reference, and there is no read URL to show an uploaded file. Before use the routes also need: allowed content types and a size limit, server-side check of the uploaded object (today `sha256` and size are trusted from the client), 409 for a duplicate file (today a 500), and a correct `complete` response (it returns an empty `uploadUrl`, which fails the schema) |
| Price list and emergency bar editing | The published site does not render them yet. Add each with its renderer |
| Service area, show or hide sections, reorder | Needs the renderer |
| Document v3, 27 blocks, 8 pages, 12 packs | ADR-0019 follow-up; own plan |
| Visitor events and enquiry form on published sites | Needed for Traffic and Enquiries to receive real data. Recommend as the next website step after the MVP |
| Undo across saves, merge of concurrent edits, live co-editing | Not needed for one or two editors |

## 5. Tests (for the later build)

- API: missing or stale `If-Match`, duplicate publish with the same key, duplicate slug, cross-org access, plan and template gates.
- Panel: each state in 3.2, autosave ordering, 409 flow keeps the text, publish confirm, restore confirm, role behaviour.
- Contract parse tests for every route used.

## 6. Decisions (2026-12-05)

1. Option A is the MVP; the block canvas stays only as a labelled preview.
2. Publish and rollback stay owner and manager.
3. The Editor is built after ADR-0042 Phases B to D.

## 7. Acceptance (MVP)

- A user can change the hero text and colour, save, publish, see the live status, and restore an earlier version.
- What the preview shows is what is published.
- No save or publish can overwrite a newer draft.
- No success message without an API success. No invented data without a "Sample data" label.
