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
  {
    // NativeWind's text-xs/sm/base/lg/xl set a lineHeight, and a lineHeight on
    // an iOS TextInput clips descenders (g, p, y). Fixed one input at a time
    // through 2026-09-16; this makes the next one a lint error instead.
    // Matches <TextInput> and <BottomSheetTextInput> className literals and
    // template literals. Use text-[14px] / text-[16px] on inputs.
    files: ['**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "JSXOpeningElement[name.name=/TextInput$/] > JSXAttribute[name.name='className'] > Literal[value=/(^|\\s)text-(xs|sm|base|lg|xl|\\dxl)(\\s|$)/]",
          message:
            'text-xs/sm/base/lg/xl set a lineHeight, which clips descenders on iOS TextInput. Use text-[14px] or text-[16px].',
        },
        {
          selector:
            "JSXOpeningElement[name.name=/TextInput$/] > JSXAttribute[name.name='className'] TemplateElement[value.raw=/(^|\\s)text-(xs|sm|base|lg|xl|\\dxl)(\\s|$)/]",
          message:
            'text-xs/sm/base/lg/xl set a lineHeight, which clips descenders on iOS TextInput. Use text-[14px] or text-[16px].',
        },
      ],
    },
  },
]);
