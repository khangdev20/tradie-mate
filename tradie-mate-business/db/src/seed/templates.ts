import type { TemplatePreset } from '@tradiemate/site-schema'
import { db } from '../client'
import { templates } from '../schema'

/**
 * Ba template free seed từ ngày đầu (ADR-0009 / spec "Templates from day one").
 * Ở init mỗi preset chỉ dùng section hero; section khác thêm vào preset khi được build sau.
 */

type SeedTemplate = {
  id: string
  name: string
  trades: string[]
  preset: TemplatePreset
  previewImages: string[]
}

function heroPreset(templateId: string, variant: string, brandColor: string): TemplatePreset {
  return {
    templateId,
    sections: [{ id: 'hero', type: 'hero', variant, hidden: false }],
    theme: { brandColor, buttonShape: 'rounded', stickyCallBar: true },
  }
}

const FREE_TEMPLATES: SeedTemplate[] = [
  {
    id: 'clean',
    name: 'Clean',
    trades: [],
    preset: heroPreset('clean', 'clean', '#1f6feb'),
    previewImages: [],
  },
  {
    id: 'photo-first',
    name: 'Photo first',
    trades: [],
    preset: heroPreset('photo-first', 'photo', '#0f766e'),
    previewImages: [],
  },
  {
    id: 'local-services',
    name: 'Local services',
    trades: [],
    preset: heroPreset('local-services', 'local', '#b45309'),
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
          preset: t.preset,
          previewImages: t.previewImages,
          status: 'live',
        },
      })
  }
}

// Chạy trực tiếp: `npm run db:seed` (tsx src/seed/templates.ts)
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
