/**
 * Dev-only sample data for board elements that have no Core API yet (ADR-0057).
 *
 * Release builds get `undefined`, so screens hide the element (or show their real empty
 * state) and never show invented figures to tradies (Feature Guide: "No invented reviews
 * or numbers"). Put every sample value in src/sample/ so it can be deleted in one place
 * when the endpoint exists.
 */
export function devSample<T>(value: T): T | undefined {
  return __DEV__ ? value : undefined
}
