import React from 'react'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { useTheme } from '../../theme'

type Shape =
  | { d: string }
  | { cx: number; cy: number; r: number }
  | { x: number; y: number; width: number; height: number; rx?: number }

// Outline icons on a 24px grid, stroke 1.75, round caps/joins.
// Paths marked (design) are copied verbatim from the Claude Design artboards.
const ICONS = {
  home: [{ d: 'M3 10.5 12 3l9 7.5' }, { d: 'M5 9v11h5v-6h4v6h5V9' }], // design
  briefcase: [
    { x: 3, y: 7, width: 18, height: 13, rx: 2.5 },
    { d: 'M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7' },
    { d: 'M3 13h18' },
  ], // design
  receipt: [{ d: 'M6 3h12v18l-3-2-3 2-3-2-3 2z' }, { d: 'M9.5 8h5M9.5 12h5' }], // design
  user: [{ cx: 12, cy: 8, r: 4 }, { d: 'M4.5 20c.6-3.6 3.8-5.5 7.5-5.5s6.9 1.9 7.5 5.5' }], // design
  document: [{ d: 'M7 3h7l4 4v14H7z' }, { d: 'M14 3v4h4' }], // design
  chart: [{ d: 'M5 20V10M12 20V4M19 20v-7' }], // design
  settings: [
    { cx: 12, cy: 12, r: 3 },
    { d: 'M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1' },
  ], // design
  chevronRight: [{ d: 'M9 6l6 6-6 6' }], // design
  chevronLeft: [{ d: 'M15 5l-7 7 7 7' }], // design
  chevronDown: [{ d: 'M7 10l5 5 5-5' }], // design
  arrowLeft: [{ d: 'M19 12H5M11 6l-6 6 6 6' }], // design
  arrowRight: [{ d: 'M5 12h14M13 6l6 6-6 6' }],
  camera: [
    { d: 'M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.5h6.6l1 1.5h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z' },
    { cx: 12, cy: 12.5, r: 3.2 },
  ], // design
  checkCircle: [{ cx: 12, cy: 12, r: 10 }, { d: 'M7.5 12.5l3 3 6-6.5' }], // design
  check: [{ d: 'M5 12.5l4.5 4.5L19 7.5' }], // design
  phone: [
    { d: 'M5 4h4l1.8 4.6-2.3 1.4a11 11 0 0 0 5.5 5.5l1.4-2.3L20 15v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z' },
  ], // design
  message: [{ d: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-5 4z' }], // design
  search: [{ cx: 11, cy: 11, r: 6.5 }, { d: 'M16 16l4.5 4.5' }], // design
  plus: [{ d: 'M12 5v14M5 12h14' }], // design
  minus: [{ d: 'M5 12h14' }],
  close: [{ d: 'M6 6l12 12M18 6 6 18' }],
  moon: [{ d: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z' }], // design
  navigate: [{ d: 'M12 3 5.5 20 12 16.5 18.5 20z' }], // design
  contactless: [
    { d: 'M8.5 8.5a5 5 0 0 1 0 7' },
    { d: 'M12 6a8.5 8.5 0 0 1 0 12' },
    { d: 'M15.5 3.5a12 12 0 0 1 0 17' },
  ],
  card: [{ x: 3, y: 5.5, width: 18, height: 13, rx: 2.5 }, { d: 'M3 10h18M7 15h3' }],
  qr: [
    { x: 4, y: 4, width: 6, height: 6, rx: 1 },
    { x: 14, y: 4, width: 6, height: 6, rx: 1 },
    { x: 4, y: 14, width: 6, height: 6, rx: 1 },
    { d: 'M14 14h2v2M20 14v.01M14 20h2M18 18h2v2' },
  ],
  link: [
    { d: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1' },
    { d: 'M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1' },
  ],
  bank: [{ d: 'M3 9.5 12 4l9 5.5' }, { d: 'M5 10v8M9.5 10v8M14.5 10v8M19 10v8' }, { d: 'M3 20h18' }],
  cash: [{ x: 2.5, y: 6, width: 19, height: 12, rx: 2 }, { cx: 12, cy: 12, r: 2.75 }, { d: 'M6 10v4M18 10v4' }],
  wifiOff: [
    { d: 'M3 3l18 18' },
    { d: 'M8.5 16.5a5 5 0 0 1 7 0' },
    { d: 'M5 12.5a10 10 0 0 1 4-2.3' },
    { d: 'M19 12.5a10 10 0 0 0-3.2-2' },
    { d: 'M12 20h.01' },
  ],
  sync: [
    { d: 'M20 11a8 8 0 0 0-14.5-4.5L4 8' },
    { d: 'M4 4v4h4' },
    { d: 'M4 13a8 8 0 0 0 14.5 4.5L20 16' },
    { d: 'M20 20v-4h-4' },
  ],
  clock: [{ cx: 12, cy: 12, r: 9 }, { d: 'M12 7.5V12l3 2' }],
  calendar: [{ x: 3.5, y: 5, width: 17, height: 15.5, rx: 2.5 }, { d: 'M3.5 10h17M8 3v4M16 3v4' }],
  bell: [{ d: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z' }, { d: 'M10 20.5a2 2 0 0 0 4 0' }],
  pen: [{ d: 'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z' }, { d: 'M13.5 6.5l4 4' }],
  image: [{ x: 3.5, y: 4.5, width: 17, height: 15, rx: 2.5 }, { cx: 9, cy: 10, r: 1.75 }, { d: 'M20.5 16l-5-5L6 19.5' }],
  mapPin: [{ d: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z' }, { cx: 12, cy: 10, r: 2.5 }],
  star: [{ d: 'M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z' }],
  info: [{ cx: 12, cy: 12, r: 9 }, { d: 'M12 11v5M12 8h.01' }],
  alert: [{ d: 'M12 4 2.5 20h19z' }, { d: 'M12 10v4.5M12 17.5h.01' }],
  mail: [{ x: 3, y: 5.5, width: 18, height: 13, rx: 2.5 }, { d: 'M3.5 7l8.5 6 8.5-6' }],
  share: [{ d: 'M12 3v12' }, { d: 'M7.5 7.5 12 3l4.5 4.5' }, { d: 'M5 12v7.5h14V12' }],
  upload: [{ d: 'M12 15V4' }, { d: 'M7.5 8.5 12 4l4.5 4.5' }, { d: 'M4.5 15v4.5h15V15' }],
  trash: [{ d: 'M4.5 7h15' }, { d: 'M9.5 7V4.5h5V7' }, { d: 'M6.5 7l1 13h9l1-13' }],
  lock: [{ x: 5, y: 10.5, width: 14, height: 10, rx: 2.5 }, { d: 'M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5' }],
  more: [{ d: 'M6 12h.01M12 12h.01M18 12h.01' }],
  backspace: [{ d: 'M9 5h11v14H9l-6-7z' }, { d: 'M12.5 9.5l5 5M17.5 9.5l-5 5' }],
  logOut: [{ d: 'M15 4h4v16h-4' }, { d: 'M10 8l-4 4 4 4' }, { d: 'M6 12h10' }],
} satisfies Record<string, Shape[]>

export type IconName = keyof typeof ICONS
export const ICON_NAMES = Object.keys(ICONS) as IconName[]

interface IconProps {
  name: IconName
  size?: number
  /** Defaults to the theme text colour */
  color?: string
  strokeWidth?: number
}

/** Decorative by default: hidden from screen readers. Label the control that wraps it. */
export function Icon({ name, size = 24, color, strokeWidth = 1.75 }: IconProps) {
  const { colors } = useTheme()
  const stroke = color ?? colors.text
  const shapes: Shape[] = ICONS[name]
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {shapes.map((s, i) => {
        if ('d' in s) return <Path key={i} d={s.d} />
        if ('r' in s) return <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} />
        return <Rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} />
      })}
    </Svg>
  )
}
