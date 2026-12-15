/**
 * Dev-only sample values for the job screens (ADR-0057). Read them through `devSample()`
 * so release builds get `undefined` and hide the element.
 *
 * Delete each value once Core returns it.
 */

/**
 * Today → Next job: "18 min away" (docs/design/Main.dc.html).
 * No Core endpoint returns the drive time to the next job before the commute starts:
 * `GET /tradies/dashboard` has no travel field, and `POST /maps/route` needs the phone's
 * live position, which Today does not ask for.
 */
export const SAMPLE_NEXT_JOB_TRAVEL_MIN = 18
