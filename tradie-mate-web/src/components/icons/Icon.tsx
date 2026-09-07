import type { CSSProperties } from "react";

/**
 * Glyph ids available in the IconSprite (MCI outline set, fill-based).
 * Each id maps to the `<symbol id="i-<name>">` definition copied verbatim
 * from the TradieMate design file.
 */
export type IconName =
  | "wrench"
  | "lightning"
  | "hammer"
  | "hardhat"
  | "marker"
  | "navigate"
  | "phone"
  | "message"
  | "bell"
  | "file"
  | "dollar"
  | "check-circle"
  | "alert"
  | "close-circle"
  | "info"
  | "wifi-off"
  | "wifi"
  | "plus"
  | "camera"
  | "scan"
  | "star"
  | "account"
  | "calendar"
  | "home"
  | "briefcase"
  | "receipt"
  | "truck"
  | "water"
  | "menu"
  | "close"
  | "sync"
  | "signature"
  | "camera-plus"
  | "check"
  | "cellphone"
  | "xero";

export interface IconProps {
  /** Glyph id from the IconSprite symbol set (renders `<use href="#i-<name>">`). */
  name: IconName;
  /** Pixel size; applied to both width and height. Defaults to 24 (the sprite viewBox). */
  size?: number | string;
  /**
   * Glyph color. The sprite is FILL-based (design-file convention: the
   * referencing svg sets `fill`, never stroke), so color is applied via
   * `fill="currentColor"` + `color` on the svg. Overrides any CSS `color`
   * (e.g. a Tailwind `text-*` utility); an explicit `style.color` still wins.
   */
  color?: string;
  className?: string;
  style?: CSSProperties;
  /** Marks the icon decorative for assistive tech. Defaults to true. */
  "aria-hidden"?: boolean;
}

/**
 * Renders a single MCI glyph from <IconSprite />, replicating the design
 * doc's rendering contract:
 * `<svg width height viewBox="0 0 24 24" fill="currentColor"><use href="#i-<name>"/></svg>`
 * (design doc sets a color via `fill` on the svg; we use currentColor so the
 * `color` prop or a `text-*` utility class tints the glyph).
 */
export function Icon({
  name,
  size = 24,
  color,
  className,
  style,
  "aria-hidden": ariaHidden = true,
}: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden={ariaHidden}
      className={className}
      style={{ color, ...style }}
    >
      <use href={`#i-${name}`} />
    </svg>
  );
}
