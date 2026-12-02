// Cross-import boundaries between tradie-mate-business/ and the core API (ADR-0006).
// tradie-mate-business/* MUST NOT import tradie-mate-api and vice versa; share only via packages/*.
// Usage: npx eslint -c eslint.config.boundaries.mjs "packages/ui/src/**/*.{ts,tsx}" "packages/ui-native/src/**/*.{ts,tsx}" "tradie-mate-business/**/*.{ts,tsx}" "tradie-mate-api/**/*.{ts,tsx}"
// (Each app in tradie-mate-business/ and core should also extend this rule in its own
//  eslint config when scaffolded, so it runs in that app's CI.)

import tsParser from '@typescript-eslint/parser'

const forbidCoreFromBusiness = {
  files: ['tradie-mate-business/**/*.{ts,tsx}'],
  languageOptions: { parser: tsParser },
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/tradie-mate-api', 'tradiemate-backend'],
            message:
              'tradie-mate-business/* must not import tradie-mate-api. Share via packages/* (contracts, auth, domain).',
          },
        ],
      },
    ],
  },
}

const forbidBusinessFromCore = {
  files: ['tradie-mate-api/**/*.{ts,tsx}'],
  languageOptions: { parser: tsParser },
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/tradie-mate-business', '@tradiemate/business-*'],
            message:
              'tradie-mate-api must not import tradie-mate-business/*. Communicate via webhook/outbox + internal API.',
          },
        ],
      },
    ],
  },
}

const forbidAppsFromUi = {
  files: ['packages/ui/src/**/*.{ts,tsx}'],
  languageOptions: { parser: tsParser },
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              '@/**',
              '**/tradie-mate-api',
              '**/tradie-mate-app',
              '**/tradie-mate-business',
              '**/tradie-mate-web',
              '@tradiemate/business-*',
              'tradiemate-backend',
            ],
            message: 'packages/ui must not import application code.',
          },
        ],
      },
    ],
  },
}

const forbidAppsFromUiNative = {
  files: ['packages/ui-native/src/**/*.{ts,tsx}'],
  languageOptions: { parser: tsParser },
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              '@/**',
              '**/tradie-mate-api',
              '**/tradie-mate-app',
              '**/tradie-mate-business',
              '**/tradie-mate-web',
              '@tradiemate/ui',
              '@tradiemate/business-*',
              'tradiemate-backend',
            ],
            message:
              'packages/ui-native must not import application code or the web UI package. Components are presentational: strings and callbacks in, theme tokens only.',
          },
        ],
      },
    ],
  },
}

export default [forbidCoreFromBusiness, forbidBusinessFromCore, forbidAppsFromUi, forbidAppsFromUiNative]
