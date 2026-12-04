# Panel UI sync screenshots (ADR-0045)

## Capture method

**No signed-in local stack was available** when this sync landed (Panel `:4200` and Business API health were unreachable). Before/after PNGs were therefore **not** written here.

Verification used the Panel’s Vitest fixtures instead (`npm test` → 16 files / 94 tests, all passing). Those fixtures exercise loading, empty, error, role redaction, and filled layouts for every wired screen.

## What to capture by hand

For each wired route below, at **1440** and **390** widths, light mode only (dark is N/A):

| Screen | Route |
| --- | --- |
| Overview | `/dashboard` |
| Customers | `/dashboard/customers` |
| Payments | `/dashboard/payments` |
| Reports | `/dashboard/reports` |
| Quotes | `/dashboard/quotes` |
| Reviews | `/dashboard/reviews` |
| Schedule | `/dashboard/schedule` |
| Enquiries | `/dashboard/enquiries` |
| Traffic | `/dashboard/traffic` |
| Domain | `/dashboard/domain` |
| Sites | `/sites` |
| Templates store | `/dashboard/templates/store` |
| Unwired reference | `/dashboard/team` |

Suggested filenames: `{screen}-after-1440.png`, `{screen}-after-390.png`.
