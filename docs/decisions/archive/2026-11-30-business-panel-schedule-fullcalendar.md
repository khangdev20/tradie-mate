# ADR: Replace Schedule board grid with a calendar library (FullCalendar)

## Metadata
- **Date created:** 2026-11-30
- **Status:** `STATUS: REJECTED` (superseded by [first-party schedule calendar](../2026-11-30-business-panel-first-party-schedule-calendar.md); archived 2026-12-01)
- **Scope of impact:** `tradie-mate-business/panel` (Schedule page), optionally thin CSS tokens in panel; `packages/ui` `ScheduleGrid` may remain for other uses or become unused on this route
- **Related spec:** `docs/specs/2026-11-28-business-website-and-panel.md` (schedule as Business capability)
- **Related design:** Current artboard `docs/design/SiteSchedule.dc.html` is a **crew × day** table. Product reference (user image) is a **time-grid** calendar (Day / Week / Month / Agenda) with event blocks — this ADR **intentionally diverges** from SiteSchedule toward the reference and GTM “weekly calendar / drag-to-reschedule” direction.

---

## 1. Context & Problem to Solve

- `/dashboard/schedule` today uses a custom `ScheduleGrid` (crew rows × day columns) + “Not given out yet” assign panel. It is a static prototype and does not match the calendar UX the product owner wants (time axis, coloured event blocks, Day/Week/Month/Agenda, today/prev/next).
- Building that from scratch duplicates a solved problem and will fight accessibility/drag behaviour. A maintained React calendar library is appropriate.
- Still a **prototype** (sample jobs); no live jobs API in this step. Assign-unassigned flow can stay as a side panel or simplify to “events without assignee” styling.

### Constraints
- MIT / open-source preferred for panel dependency (no new paid license unless explicitly approved).
- Style with `--tm-*` (no default blue “SaaS calendar” look dominating the panel).
- React 19 + Next 16 client component; CSS must load only on Schedule (or scoped) to avoid global bleed.
- Touch ≥ 40–44px on chrome controls we own; respect `prefers-reduced-motion` where the library allows.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): **FullCalendar** community (`@fullcalendar/react` + daygrid / timegrid / list / interaction)

```
┌─────────────────────────────────────────────┬──────────────────┐
│ Today  ‹ ›   Week of …     Day Week Month Agenda │ Not given out │
│ [time-grid / month / list — FullCalendar]         │ yet (panel)   │
└─────────────────────────────────────────────┴──────────────────┘
```

- **Technical description:**
  - Add deps to `tradie-mate-business/panel`: `@fullcalendar/react`, `@fullcalendar/core`, `@fullcalendar/daygrid`, `@fullcalendar/timegrid`, `@fullcalendar/list`, `@fullcalendar/interaction`.
  - Rewrite `ScheduleBoard` as a client calendar: map sample `scheduleJobs` → events (`title`, `start`/`end`, `backgroundColor` / classNames by crew or status).
  - Views: **timeGridDay**, **timeGridWeek**, **dayGridMonth**, **listWeek** (Agenda). Skip **Year** (Premium).
  - Toolbar: today, prev, next, title, view switcher (library toolbar, restyled via CSS variables / overrides to `--tm-*`).
  - Keep the right-hand **“Not given out yet”** card for unassigned jobs (prototype assign can set `tradie` + start on the calendar, or open as a follow-up if interaction is too heavy for v1).
  - Optional v1.1: crew filter checkboxes (colours) above or beside the grid — mirrors the reference “calendars” list without Premium resource rows.
  - **Do not** put FullCalendar inside `packages/ui` (heavy, app-specific). Leave `DayTimeline` on Overview as-is.
  - Drag/resize: enable `editable` for prototype feedback; no server persistence yet.
- **Advantages:** Closest to the reference image; mature a11y/keyboard baseline; matches GTM calendar direction; free community plugins cover Day/Week/Month/Agenda.
- **Disadvantages / Trade-offs:** Diverges from SiteSchedule crew-table artboard; Premium would be needed later for true resource timeline (one row per tradie). Default FC styling needs deliberate token theming.
- **Risks & mitigations:** CSS conflicts with Tailwind → import FC CSS in the Schedule client module only; wrap in a `tm-schedule-cal` root. Bundle size → dynamic `import()` of the calendar client if needed.

### Option B: **Schedule-X** or **react-big-calendar**

- Lighter / more modern APIs in places.
- **Reason for not choosing as default:** Weaker out-of-the-box match to the reference chrome (toolbar + timegrid + list); FullCalendar is the de-facto match for that screenshot language.

### Option C: FullCalendar **Premium** resource timeline (crew as rows)

- True “one row per tradie” + time axis.
- **Reason for not choosing now:** Paid license; not required to satisfy the supplied reference (which is a standard time-grid, not resource rows). Revisit if crew-row scheduling becomes mandatory.

### Option D: Keep custom grid, only restyle

- **Reason for not choosing:** Explicit ask to use a library; custom won’t reach Day/Week/Month/Agenda + drag cheaply.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- Page keeps one `<h1>` via `DashboardPage` / `PageHeader`. Calendar region: `aria-label="Schedule calendar"` (or FC’s landmark). Event text must include job title + time (not colour alone).
- Unassigned list stays a labelled list/`CardHeading` with buttons ≥ touch size.
- Status / confirmation after assign: `role="status"` live region (already present).

### 3.2. Keyboard & Navigation
- Rely on FullCalendar’s built-in keyboard support for date nav; our Segmented/toolbar replacements must keep `:focus-visible` rings.
- Drag is mouse/pointer; keyboard alternative = select event + edit later (document as prototype limit) or use list view.

### 3.3. Visual, Cognitive & Motor
- Theme events with `--tm-cta` / warn / fill tokens; left accent border OK; no glow shadows.
- Contrast: event titles on tint backgrounds must meet AA (prefer ink on tint, not white on pale green).
- `prefers-reduced-motion`: disable non-essential FC animations via CSS if present.
- Touch: toolbar buttons min 40px in our overrides.

---

## 4. Verification Plan
- [x] `npm install` FullCalendar packages in panel; `npm run type-check` panel
- [ ] Manual: switch Day/Week/Month/Agenda; today/prev/next; events render from sample data
- [ ] Keyboard focus visible on toolbar; unassigned panel still usable
- [ ] Visual: calendar sits in content column under shell header; uses tm colours not stock blue
- [ ] *(If browser tools available)* snapshot `/dashboard/schedule`

---

## 5. Human Sign-off
- **Decision:** `APPROVED` — Option A (FullCalendar community)
- **Approver:** Product owner (chat approval)
- **Date approved:** 2026-11-30
- **Notes / Attached conditions:** Day/Week/Month/Agenda; keep unassigned panel; theme with `--tm-*`.
