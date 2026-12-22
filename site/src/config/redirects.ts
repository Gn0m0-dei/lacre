import { SITE } from './site.ts'

export const REDIRECTS: Readonly<Record<string, string>> = Object.freeze({
  '/guides/codecs': `${SITE.base}/guides/values/`,
  '/guides/constant-length': `${SITE.base}/concepts/limits/`,
  '/guides/keys-and-rotation': `${SITE.base}/guides/passphrases/`,
  '/guides/sign-or-seal': `${SITE.base}/concepts/how-it-works/`,
  '/guides/writing-a-codec': `${SITE.base}/guides/values/`,
})
