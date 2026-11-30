module.exports = {
  dependencies: {
    '@nozbe/watermelondb': {
      // iOS uses the existing Podfile entry. Android's legacy database stays disabled.
      platforms: { ios: null, android: null },
    },
  },
}
