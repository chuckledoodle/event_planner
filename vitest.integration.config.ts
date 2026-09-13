import { defineConfig } from 'vitest/config'
import path from 'path'

// Integration suite: talks to the DEV Supabase project with real users.
// Run with `npm run test:integration`. Files run serially — they share one
// seeded cast and each cleans up what it creates.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.ts'],
    globalSetup: ['tests/integration/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
})
