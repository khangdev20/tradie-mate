import type { ThumbnailKind } from "@tradiemate/ui";

export const trades = ["All trades", "Plumber", "Electrician", "Carpenter", "Landscaper", "Roofer", "Painter"] as const;
export type Trade = (typeof trades)[number];

type Template = {
  id: ThumbnailKind;
  name: string;
  description: string;
  trades: Trade[];
  badge: string;
  tier: "free" | "paid";
  owned: boolean;
  current?: boolean;
};

export const templates: Template[] = [
  { id: "local", name: "Local services", description: "Lists what you do and where, so Google finds you.", trades: ["Plumber", "Electrician"], badge: "In use", tier: "free", owned: true, current: true },
  { id: "clean", name: "Clean", description: "Plain and quick to read. Good for most trades.", trades: ["All trades"], badge: "Free", tier: "free", owned: true },
  { id: "photo", name: "Photo first", description: "A big photo of your work up top.", trades: ["Carpenter", "Landscaper"], badge: "Free", tier: "free", owned: true },
  { id: "harbour", name: "Harbour", description: "Bold colour band with your best job photo beside the call button.", trades: ["Plumber", "Electrician"], badge: "A$9", tier: "paid", owned: false },
  { id: "night", name: "Night Shift", description: "Dark, with a 24/7 bar on top. Built for emergency call-outs.", trades: ["Plumber", "Electrician"], badge: "Yours", tier: "paid", owned: true },
  { id: "ironbark", name: "Ironbark", description: "Split hero, timber tones, a big gallery of finished work.", trades: ["Carpenter", "Roofer"], badge: "A$9", tier: "paid", owned: false },
  { id: "bright", name: "Brightline", description: "High contrast panels that read well on a phone in sunlight.", trades: ["Electrician"], badge: "A$9", tier: "paid", owned: false },
  { id: "garden", name: "Garden Path", description: "Centred and calm, with room for before and after photos.", trades: ["Landscaper", "Painter"], badge: "A$19 · Premium", tier: "paid", owned: false },
];
