import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/features/fields/slot-selection.ts'],
      reporter: ['text', 'html'],
      thresholds: { lines: 50, functions: 50, branches: 50, statements: 50 },
    },
  },
})
