const rnPreset = require('@react-native/jest-preset');

module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|react-native-.*|@sentry/react-native|@react-native-firebase|@nozbe/.*|@rnmapbox|@react-navigation/.*|@tradiemate/ui-native)/)',
  ],
  moduleNameMapper: {
    ...rnPreset.moduleNameMapper,
    '^react$': '<rootDir>/node_modules/react',
    '^react-native-svg$': '<rootDir>/node_modules/react-native-svg',
    '^react-native-safe-area-context$': '<rootDir>/node_modules/react-native-safe-area-context',
    '^react-native-haptic-feedback$': '<rootDir>/node_modules/react-native-haptic-feedback',
  },
};