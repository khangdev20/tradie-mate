# ADR: First-party Schedule calendar (remove FullCalendar)

## Metadata
- **Date created:** 2026-11-30
- **Status:** `STATUS: APPROVED`
- **Scope of impact:** `tradie-mate-business/panel` (Schedule), `packages/ui` (`dash` schedule primitives), deps (`@fullcalendar/react`, `temporal-polyfill`)
- **Supersedes:** [2026-11-30-business-panel-schedule-fullcalendar.md](archive/2026-11-30-business-panel-schedule-fullcalendar.md) (APPROVED Option A — FullCalendar) after visual review: library chrome does not sit cleanly on TradieMate `--tm-*` / shell hierarchy.
- **Related design:** `docs/design/SiteSchedule.dc.html` (crew × day); product still wants a clear week schedule + unassigned panel.

---

## 1. Context & Problem to Solve

- FullCalendar was shipped on `/dashboard/schedule` for Day/Week/Month/Agenda. After review, it still reads as **third-party UI** (toolbar density, grid chrome, theme CSS) and fights the panel design system even with overrides.
- TradieMate already has DS pieces that work: `Segmented`, `ScheduleBlock`, `ScheduleGrid`, `DayTimeline`, `DashCard`, visual hierarchy tokens. A **first-party** calendar/board can match the shell exactly.
- Scope stays **prototype** (sample jobs): no jobs API; keep assign-from-“Not given out yet”.

### Constraints
- No new calendar SaaS dependency for this surface.
- Use `--tm-*` only; no FC theme CSS.
- **Drag and drop is required** (product): move jobs between days/slots (and onto the board from “Not given out yet” where practical). Pointer DnD for the prototype; keyboard alternative documented (select job → activate target cell) so placement is not pointer-only.
- **Job cards must be information-complete** (product): every calendar item shows **who is assigned** and the **job / customer details** a tradie needs for that visit — not title-only chips.
- A11y: one page `h1`; calendar region labelled; status not colour-alone; touch ≥ 40–44px; `prefers-reduced-motion` (no decorative drag animation).
- Prefer extending `packages/ui` schedule primitives so Overview `DayTimeline` and Schedule stay consistent.
- Prefer the **HTML5 Drag and Drop API** or a tiny pointer-based handler in-house — **do not** add `dnd-kit` / `react-beautiful-dnd` unless an implementation spike proves native DnD is insufficient (would need a follow-up note on this ADR).

### Job card content model (prototype sample data)

Each assigned calendar item (`ScheduleJobCard`) exposes at least:

| Field | Purpose |
| --- | --- |
| **Assignee** | Name (+ optional short role); unassigned state is explicit (“Not assigned”), never blank |
| **When** | Start time (and end or duration if known) |
| **Work** | Job / work type line (e.g. “Hot water”, “Blocked drain”) |
| **Customer** | Customer display name |
| **Where** | Suburb / address short form for the visit |
| **Status** | Text + tone (Confirmed / Waiting / …) |

Optional on the card when space allows (Week compact vs Day expanded): phone, notes, “on site”. **Week** may use a compact stack (assignee · time · work · customer · suburb · status); **Day** (and focus/detail) shows the full set without truncation where possible. Screen reader label concatenates the same fields so colour/layout is not the only channel.
Extend `_data/scheduleJobs` (and related sample types) so every job carries `tradie` / assignee label, `customer`, `suburb` (or address), `work`, `time`, `status` — not only `work` + `tradie` id.

---

## 2. Proposed Options & Trade-offs

### Option A (Proposed): First-party **time-aware week/day board** + unassigned panel + **DnD**

```
┌──────────────────────────────────────────┬─────────────────┐
│ Today  ‹ ›   Week label     [Day|Week]   │ Not given out   │
│ Hour lanes × days (or day detail)        │ yet (draggable) │
│ Job chips (draggable)                    │                 │
└──────────────────────────────────────────┴─────────────────┘
```

- **Technical description:**
  1. **Remove** `@fullcalendar/react`, `temporal-polyfill`, and Schedule-only FC CSS.
  2. Add first-party components under `packages/ui/src/dash/` (e.g. `ScheduleToolbar`, `WeekTimeGrid`, `ScheduleJobCard` replacing thin `ScheduleBlock`) with `draggable` cards and droppable day/time targets.
  3. **Week:** columns = days in the sample week; **stacked job cards** per day (compact content model above). Escalate to absolute minute lanes only if needed after review.
  4. **Day:** denser / expanded `ScheduleJobCard` (full customer + visit fields).
  5. Toolbar: Today / prev / next / title + `Segmented` Day|Week (Month/Agenda **out of v1**).
  6. **DnD behaviours (v1):**
     - Drag an assigned job card onto another day (and time slot if shown) → update sample state + `role="status"` announcement (include assignee + customer in the announcement).
     - Drag an unassigned job from the side panel onto a day/slot → assign to a crew member (drop target may be day column or a crew lane depending on final A/B layout); card then shows assignee + customer fields.
     - Drop on “cannot take jobs” / disabled targets → reject + announce; no silent fail.
     - Click-to-select + click-target remains as keyboard-friendly fallback.
  7. Unassigned side-panel rows also show customer + suburb + work (not work-only) so tradies see what they are picking up before placing.
  8. Wire `ScheduleBoard` only; Overview may keep simpler timeline chips unless we share `ScheduleJobCard` compact variant.

- **Advantages:** Full DS control; no theme fight; DnD owned end-to-end; matches “calendar” ask better than crew-only grid.
- **Disadvantages / Trade-offs:** We own DnD edge cases; Month/Agenda not in v1; hybrid week is not a pixel FC clone.
- **Risks:** DnD a11y gaps → mitigate with explicit keyboard place path + live region; hit targets too small → chips/cells ≥ 40px.

### Option B: Restore **SiteSchedule crew × day** grid + **DnD** + rich job cards

- Polished `ScheduleGrid` (crew rows × days) per `SiteSchedule.dc.html`, with drag job ↔ day cell and from unassigned panel.
- Same **Job card content model** (assignee is implied by row + still shown on card for clarity when dragged; customer / suburb / work / time / status required).
- **When to choose:** Prefer “who works which day” over a time-axis calendar. Still DS-native; DnD is cell-to-cell rather than time-slot.

### Option C: Keep FullCalendar, deeper CSS restyle

- **Reason for not choosing:** Explicit feedback that the library still does not fit the design system; further overrides raise maintenance cost.

---

## 3. Pre-Decision Human Accessibility & UX Audit

### 3.1. Semantics & Screen Reader
- `DashboardPage` keeps one `<h1>`. Board: `<table>` or labelled grid (`role="grid"` / row+cell) with day and crew/time headers.
- Job cards: accessible name includes **assignee, time, work, customer, place, status** (not colour-only). Unassigned cards say “Not assigned” explicitly.
- Unassigned list: button pattern + `aria-pressed`; visible customer + suburb + work.
- Live region for assign/move announcements (who / which customer / whereto).

### 3.2. Keyboard & Navigation
- Toolbar controls tabbable with `focusRing`.
- **Pointer:** HTML5 / pointer DnD for move and assign.
- **Keyboard (required fallback):** focus job → shortcut or button “Move” / select → focus drop cell → Activate to place. Announce result in a live region. Drag must not be the only path.

### 3.3. Visual, Cognitive & Motor
- Cards/borders per visual-hierarchy ADR (`hairline-strong`, surface cards, CTA accents).
- Status = tone + text (Confirmed / Waiting).
- Targets ≥ 40px on chips/toolbar.
- No motion beyond existing DS; respect reduced-motion.

---

## 4. Verification Plan
- [x] Remove FullCalendar deps; panel `type-check` green
- [x] `/dashboard/schedule` uses only `@tradiemate/ui` + panel code
- [x] Day/Week switch; drag job between days; drag unassigned onto board; keyboard place fallback
- [x] Every card shows assignee + customer + suburb/address + work + time + status (compact OK on Week)
- [ ] Visual: matches shell (sidebar/header/cards), no FC default chrome
- [ ] *(If browser available)* snapshot Schedule page

---

## 5. Human Sign-off
- **Decision:** `APPROVED` — Option A (first-party timed week/day + DnD + rich job cards)
- **Approver:** Product owner (chat approval)
- **Date approved:** 2026-11-30
- **Notes / Attached conditions:** Drag-and-drop required. Job cards must show assignee plus customer / visit info. Remove FullCalendar.
