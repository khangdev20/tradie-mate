const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const path = require('path');

const reanimatedDir = path.resolve(__dirname, 'node_modules/react-native-reanimated');
const semverDir = path.dirname(
  require.resolve('semver/package.json', { paths: [reanimatedDir] }),
);

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  watchFolders: [path.resolve(__dirname, '../packages/ui-native')],
  resolver: {
    nodeModulesPaths: [path.resolve(__dirname, 'node_modules')],
    disableHierarchicalLookup: true,
    extraNodeModules: {
      semver: semverDir,
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);