import type { TemplatePreset } from '@tradiemate/site-schema'
import { db } from '../client'
import { templates } from '../schema'

/**
 * Seed three free templates from day one (ADR-0009 / spec "Templates from day one").
 * Initially each preset uses only the hero section. Add other sections as they are built.
 */

/**
 * The stored preset JSON may carry a short store description (ADR-0042 B3). It is metadata for
 * the template store only: GET /v1/templates reads it with `preset->>'description'`, and the
 * site builder ignores it. No column is added.
 */
type SeedPreset = TemplatePreset & { description?: string }

type SeedTemplate = {
  id: string
  name: string
  trades: string[]
  preset: SeedPreset
  previewImages: string[]
}

function heroPreset(templateId: string, variant: string, brandColor: string, description: string): SeedPreset {
  return {
    templateId,
    sections: [{ id: 'hero', type: 'hero', variant, hidden: false }],
    theme: { brandColor, buttonShape: 'rounded', stickyCallBar: true },
    description,
  }
}

const FREE_TEMPLATES: SeedTemplate[] = [
  {
    id: 'clean',
    name: 'Clean',
    trades: [],
    preset: heroPreset('clean', 'clean', '#1f6feb', 'Plain and quick to read, with your phone number up front.'),
    previewImages: [],
  },
  {
    id: 'photo-first',
    name: 'Photo first',
    trades: [],
    preset: heroPreset('photo-first', 'photo', '#0f766e', 'A large photo of your work at the top.'),
    previewImages: [],
  },
  {
    id: 'local-services',
    name: 'Local services',
    trades: [],
    preset: heroPreset('local-services', 'local', '#b45309', 'Puts the suburbs you work in first.'),
    previewImages: [],
  },
]

export async function seedTemplates(): Promise<void> {
  const database = db()
  for (const t of FREE_TEMPLATES) {
    await database
      .insert(templates)
      .values({
        id: t.id,
        name: t.name,
        trades: t.trades,
        tier: 'free',
        priceCents: 0,
        presetVersion: 1,
        preset: t.preset,
        previewImages: t.previewImages,
        status: 'live',
      })
      .onConflictDoUpdate({
        target: templates.id,
        set: {
          name: t.name,
          trades: t.trades,
          tier: 'free',
          priceCents: 0,
          presetVersion: 1,
          preset: t.preset,
          previewImages: t.previewImages,
          status: 'live',
        },
      })
  }
}

// Run directly with `npm run db:seed` (tsx src/seed/templates.ts)
if (require.main === module) {
  seedTemplates()
    .then(() => {
      console.log(`Seeded ${FREE_TEMPLATES.length} free templates`)
      process.exit(0)
    })
    .catch((err: unknown) => {
      console.error('Template seed failed:', err)
      process.exit(1)
    })
}
