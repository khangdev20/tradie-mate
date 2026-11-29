import { ICONS, type IconName, type Shape } from "./icons";

export { ICON_NAMES, type IconName } from "./icons";

interface IconProps {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
  /** Give a label only when the icon carries meaning on its own. */
  label?: string;
}

/** Inline outline icon drawn in `currentColor`. Decorative unless `label` is set. */
export function Icon({ name, size = 24, strokeWidth = 1.75, className, label }: IconProps) {
  const shapes: Shape[] = ICONS[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      focusable="false"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {shapes.map((s, i) => {
        if ("d" in s) return <path key={i} d={s.d} />;
        if ("r" in s) return <circle key={i} cx={s.cx} cy={s.cy} r={s.r} />;
        return <rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} />;
      })}
    </svg>
  );
}
