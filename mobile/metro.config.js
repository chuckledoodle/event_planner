const { getSentryExpoConfig } = require("@sentry/react-native/metro")
const { withNativeWind } = require("nativewind/metro")

// getSentryExpoConfig wraps Expo's default config with source-map hooks so
// production stack traces are readable in Sentry after source-map upload.
const config = getSentryExpoConfig(__dirname)

module.exports = withNativeWind(config, { input: "./src/global.css" })
