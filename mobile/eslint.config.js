// Expo's flat config. `expo lint` bootstraps this file on first run, but the
// bootstrap leaves eslint itself uninstalled and then fails -- so it's checked
// in, with eslint + eslint-config-expo as explicit devDependencies.

const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Build output: expo export writes the web bundle here.
    ignores: ['dist/*', '.expo/*'],
  },
]);
