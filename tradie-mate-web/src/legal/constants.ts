/** Must match tradie-mate-api/src/domain/legal.ts CURRENT_LEGAL_VERSIONS */
export const LEGAL_VERSIONS = {
  terms: '2026-11-29',
  privacy: '2026-11-29',
  // Disclaimer content is merged into the Terms & Conditions document (ADR-0008),
  // but the version key is kept so API legal-consent validation stays in sync.
  disclaimer: '2026-11-29',
} as const

export type LegalDocKey = keyof typeof LEGAL_VERSIONS

/** Source documents live in docs/legal/ (reviewed by an Australian lawyer before launch). */
export const LEGAL_DOCS = {
  terms: { title: 'Terms & Conditions', source: 'docs/legal/terms-and-conditions.md' },
  privacy: { title: 'Privacy Policy', source: 'docs/legal/privacy-policy.md' },
  community: { title: 'Community Standards', source: 'docs/legal/community-standards.md' },
} as const
