// TradieMate website design system (Claude Design, rules v2.2 "web").
// See docs/decisions/2026-11-28-web-ui-component-library.md
// Re-export shared --tm-* components alongside web-only components.

export {
  cn,
  focusRing,
  onSoft,
  focusRingOnDark,
  Icon,
  ICON_NAMES,
  type IconName,
  type ButtonVariant,
  type ButtonSize,
  type ButtonProps,
  Button,
  type ButtonLinkProps,
  ButtonLink,
  type IconButtonProps,
  IconButton,
  type CardTone,
  Card,
  FeatureCard,
  MockSurface,
  PhoneFrame,
  type StatusTone,
  StatusDot,
  StatusText,
  Pill,
  initialsOf,
  Avatar,
  Rating,
  VerifiedLine,
  type StatItem,
  StatStrip,
  Notice,
  Field,
  TextInput,
  Textarea,
  PhoneInput,
  Checkbox,
  SearchField,
  SearchBar,
} from "@tradiemate/ui";

export * from "./Layout";
export * from "./SiteHeader";
export * from "./SiteFooter";
export * from "./Lists";
export * from "./Money";
export * from "./Disclosure";
export * from "./Choice";
export * from "./Flow";
