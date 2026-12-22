import type { HeaderLink } from './header.model.ts'
import { SITE } from './site.ts'

export const DOCS_LINK: HeaderLink = Object.freeze({
  href: `${SITE.base}/getting-started/quick-start/`,
  label: 'Docs',
})

export const PLAYGROUND_LINK: HeaderLink = Object.freeze({
  href: `${SITE.base}/playground/`,
  label: 'Playground',
})
