/** Join class names, skipping falsy values. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Visible keyboard focus ring. Use `onDark` on the forest band. */
export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tm-cta";
/**
 * Filled controls (#F3F2EE / #F1EFE8) vanish on a soft section (#F1EFE8),
 * so inside <Section tone="soft"> they switch to white.
 */
export const onSoft = "in-data-[tone=soft]:bg-tm-surface";

export const focusRingOnDark =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
