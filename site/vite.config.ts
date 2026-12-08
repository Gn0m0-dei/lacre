import { defineConfig } from 'vite-plus'
import { REPOSITORY_ALIAS } from '#config/repository.ts'

export default defineConfig({
  resolve: { alias: REPOSITORY_ALIAS },
  test: {
    include: ['test/**/*.test.ts'],
  },
})
