import { defineConfig, configDefaults } from 'vitest/config'
import path from 'path'

export default defineConfig({
  test: {
    environment: 'node',
    // e2e specs run under Playwright (npm run test:e2e), not vitest; mobile has
    // its own toolchain.
    // tests/integration needs dev Supabase creds: `npm run test:integration`.
    exclude: [...configDefaults.exclude, 'tests/e2e/**', 'tests/integration/**', 'mobile/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
})
