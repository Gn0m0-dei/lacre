import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  pack: {
    entry: 'src/index.ts',
    format: ['esm'],
    platform: 'neutral',
    dts: true,
    exports: true,
  },
  test: {
    include: ['test/**/*.test.ts'],
    alias: [
      {
        find: /^@gn0m0-dei\/lacre$/,
        replacement: fileURLToPath(new URL('src/index.ts', import.meta.url)),
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      thresholds: { lines: 95, statements: 95, functions: 95, branches: 90 },
    },
  },
})
