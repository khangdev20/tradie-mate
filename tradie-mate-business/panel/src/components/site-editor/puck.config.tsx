// Puck config built from the selected design template pack.
//
// The packs (docs/design/site-templates/packs.json) export one Puck Data page per page type.
// Each of the 27 section components is registered here with its variant/tone fields; the
// pack theme is applied on the canvas root so every block picks up that pack's look.
import type { Config } from "@measured/puck";
import type { ReactNode } from "react";
import { SITE_BLOCKS, SITE_META } from "./blocks";
import { packThemeVars, type TemplatePack } from "./packs";

type Field = { type: "select"; label: string; options: { label: string; value: string }[] };

function buildFields(type: string): Record<string, Field> {
  const meta = SITE_META[type];
  const fields: Record<string, Field> = {};
  if (meta?.variants?.length) {
    fields.variant = {
      type: "select",
      label: "Variant",
      options: meta.variants.map((value) => ({ label: value, value })),
    };
  }
  if (meta?.tones?.length) {
    fields.tone = {
      type: "select",
      label: "Tone",
      options: meta.tones.map((value) => ({ label: value, value })),
    };
  }
  return fields;
}

export function createPuckConfig(pack: TemplatePack): Config {
  const components: Record<string, unknown> = {};

  for (const [type, render] of Object.entries(SITE_BLOCKS)) {
    const meta = SITE_META[type];
    components[type] = {
      label: meta?.label ?? type,
      fields: buildFields(type),
      defaultProps: {
        id: type.toLowerCase(),
        variant: meta?.variants?.[0],
        tone: meta?.tones?.[0] ?? "base",
      },
      render,
    };
  }

  return {
    root: {
      fields: {},
      render: ({ children }: { children: ReactNode }) => <div style={packThemeVars(pack)}>{children}</div>,
    },
    components,
  } as unknown as Config;
}
