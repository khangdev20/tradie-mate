// Ranh giới import chéo giữa tradie-mate-business/ và core API (ADR-0006).
// tradie-mate-business/* KHÔNG import tradie-mate-api và ngược lại; chỉ dùng chung qua packages/*.
// Dùng bằng: npx eslint -c eslint.config.boundaries.mjs "tradie-mate-business/**/*.{ts,tsx}" "tradie-mate-api/**/*.{ts,tsx}"
// (Mỗi app trong tradie-mate-business/ và core cũng nên extend rule này trong eslint config của nó
//  khi được dựng, để chạy trong CI của app đó.)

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
              'tradie-mate-business/* không được import tradie-mate-api. Dùng chung qua packages/* (contracts, auth, domain).',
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
              'tradie-mate-api không được import tradie-mate-business/*. Giao tiếp qua webhook/outbox + internal API.',
          },
        ],
      },
    ],
  },
}

export default [forbidCoreFromBusiness, forbidBusinessFromCore]
