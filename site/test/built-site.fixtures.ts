import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BuiltSite } from '#helpers/links.model.ts'

export const BUILT_SITE = new URL('../dist/', import.meta.url)

export const HOME_PAGE = new URL('index.html', BUILT_SITE)

export const NOT_FOUND_PAGE = new URL('404.html', BUILT_SITE)

export const INSTALL_PAGE = new URL('getting-started/install/index.html', BUILT_SITE)

export const QUICK_START_PAGE = new URL('getting-started/quick-start/index.html', BUILT_SITE)

export const builtPageAt = (path: string) => new URL(`${path}index.html`, BUILT_SITE)

export const BUILD_FIRST = 'site/dist is missing: run vp run -r build first'

export const TEXT_ENCODING = 'utf8'

export const CODE_LANGUAGE_ATTRIBUTE = 'data-language="'

export const ATTRIBUTE_END = '"'

export const SPECIFICATION_PAGE = new URL('specification/index.html', BUILT_SITE)

export const VECTORS_PAGE = new URL('specification/vectors/index.html', BUILT_SITE)

export const SPECIFICATION_SOURCE = new URL('../../SPEC.md', import.meta.url)

export const USE_CASES_PATH = 'getting-started/use-cases/'

export const USE_CASES_PAGE = new URL(`${USE_CASES_PATH}index.html`, BUILT_SITE)

export const USE_CASE_FORM_SOURCE = new URL(
  '../../.github/ISSUE_TEMPLATE/use-case.yml',
  import.meta.url,
)

export const INFOGRAPHIC_SOURCE = new URL('../../.github/assets/how-it-works.svg', import.meta.url)

export const REPOSITORY_ROOT = new URL('../../', import.meta.url)

export const builtSite = (): BuiltSite => {
  const root = fileURLToPath(BUILT_SITE)
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
  const pages = new Map(
    files
      .filter((file) => file.endsWith('.html'))
      .map((file) => [file, readFileSync(new URL(file, BUILT_SITE), TEXT_ENCODING)]),
  )
  return { files: new Set(files), pages }
}
