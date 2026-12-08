import { existsSync, readFileSync } from 'node:fs'
import { assert, describe, expect, it } from 'vite-plus/test'
import { INSTALL } from '#config/install.ts'
import { LANGUAGES } from '#config/languages.ts'
import { Language } from '#config/languages.model.ts'
import { SITE } from '#config/site.ts'
import {
  ATTRIBUTE_END,
  BUILD_FIRST,
  builtPageAt,
  CODE_LANGUAGE_ATTRIBUTE,
  HOME_PAGE,
  INSTALL_PAGE,
  QUICK_START_PAGE,
  TEXT_ENCODING,
} from '#test/built-site.fixtures.ts'

const builtPage = (page: URL) => {
  assert.isTrue(existsSync(page), BUILD_FIRST)
  return readFileSync(page, TEXT_ENCODING)
}

const codeLanguagesOf = (page: URL) =>
  builtPage(page)
    .split(CODE_LANGUAGE_ATTRIBUTE)
    .slice(1)
    .map((rest) => rest.slice(0, rest.indexOf(ATTRIBUTE_END)))

const exampleLanguages = Object.values(Language).map((language) => LANGUAGES[language].lang)

const installFormatsOf = (language: Language) => INSTALL[language].map(({ format }) => format)

const installFormats = Object.values(Language).flatMap((language) => installFormatsOf(language))

const PLAIN_TEXT = 'text'

const SHELL = 'sh'

const examplesTimes = (count: number) =>
  Array.from({ length: count }, () => exampleLanguages).flat()

const languagePage = (language: Language) => [
  ...installFormatsOf(language),
  LANGUAGES[language].lang,
  SHELL,
]

const pageCodeLanguages = new Map([
  ['guides/sign-or-seal/', []],
  ['guides/purposes/', []],
  ['guides/expiry/', [...exampleLanguages, PLAIN_TEXT]],
  ['guides/keys-and-rotation/', examplesTimes(3)],
  ['guides/errors/', exampleLanguages],
  ['guides/constant-length/', exampleLanguages],
  ['guides/codecs/', exampleLanguages],
  ['guides/writing-a-codec/', exampleLanguages],
  ['concepts/how-it-works/', [SHELL]],
  ['concepts/threat-model/', []],
  ['concepts/limits/', []],
  ['concepts/compared-with/', []],
  ['languages/typescript/', [...installFormatsOf(Language.TypeScript), SHELL]],
  ['languages/python/', languagePage(Language.Python)],
  ['languages/go/', languagePage(Language.Go)],
  ['languages/dotnet/', languagePage(Language.DotNet)],
  ['languages/rust/', languagePage(Language.Rust)],
  ['languages/java/', languagePage(Language.Java)],
  ['languages/php/', [...installFormatsOf(Language.Php), SHELL, SHELL]],
])

describe('the built site', () => {
  it('has a home page titled with the site title', () => {
    expect(builtPage(HOME_PAGE)).toMatch(new RegExp(`<title>[^<]*${SITE.title}`))
  })

  it('shows the quick start and then the install commands on the home page, in seven languages', () => {
    expect(codeLanguagesOf(HOME_PAGE)).toEqual([...exampleLanguages, ...installFormats])
  })

  it('shows the install commands of the seven languages on the install page', () => {
    expect(codeLanguagesOf(INSTALL_PAGE)).toEqual(installFormats)
  })

  it('shows the key generation and then the quick start on the quick start page, in seven languages', () => {
    expect(codeLanguagesOf(QUICK_START_PAGE)).toEqual([...exampleLanguages, ...exampleLanguages])
  })

  it.each([...pageCodeLanguages])(
    'shows the code blocks of %s, examples in seven languages',
    (path, languages) => {
      expect(codeLanguagesOf(builtPageAt(path))).toEqual(languages)
    },
  )
})
