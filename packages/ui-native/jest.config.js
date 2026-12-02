const path = require('path');
const rnPreset = require('@react-native/jest-preset');

const reactNativeDir = path.dirname(require.resolve('react-native'));

module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  setupFilesAfterEnv: ['./jest.setup-after-env.js'],
  testMatch: ['**/__tests__/**/*.test.[jt]s?(x)'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-.*|@testing-library/react-native)/)',
  ],
  moduleNameMapper: {
    ...rnPreset.moduleNameMapper,
    '^react$': require.resolve('react'),
    '^react/package.json$': require.resolve('react/package.json'),
    '^react-test-renderer$': require.resolve('react-test-renderer'),
    '^react-test-renderer/package.json$': require.resolve('react-test-renderer/package.json'),
    '^react-native($|/.*)': `${reactNativeDir}/$1`,
  },
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/index.ts'],
};