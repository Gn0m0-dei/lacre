import { fileURLToPath } from 'node:url'

export const REPOSITORY_ALIAS: Readonly<Record<string, string>> = Object.freeze({
  '#repo': fileURLToPath(new URL('../../../', import.meta.url)),
})
