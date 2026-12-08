import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { assert, describe, expect, it } from 'vite-plus/test'
import { DOCS_LINK } from '#config/header.ts'
import { HOW_IT_WORKS_ALT } from '#config/home.ts'
import { INSTALL } from '#config/install.ts'
import { LANGUAGES } from '#config/languages.ts'
import { Language } from '#config/languages.model.ts'
import { SITE } from '#config/site.ts'
import { specificationPage } from '#helpers/specification.ts'
import {
  ATTRIBUTE_END,
  BUILD_FIRST,
  BUILT_SITE,
  builtPageAt,
  CODE_LANGUAGE_ATTRIBUTE,
  HOME_PAGE,
  INSTALL_PAGE,
  QUICK_START_PAGE,
  SPECIFICATION_PAGE,
  SPECIFICATION_SOURCE,
  TEXT_ENCODING,
  USE_CASE_FORM_SOURCE,
  USE_CASES_PAGE,
  USE_CASES_PATH,
  VECTORS_PAGE,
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

const PAGE_TITLE = /<h1[^>]*>([^<]*)</g
const DOCUMENT_TITLE = /<title>([^<]*)<\/title>/g

const TABLE_OF_CONTENTS_ENTRY = /<span style="--depth: \d+;"[^>]*>([^<]*)</g

const TABLE_OF_CONTENTS_TOP = 'Overview'

const SECTION_HEADING = /^#{2,3} /

const LINE_BREAK = '\n'

const INFOGRAPHIC_SOURCE = /src="([^"]*how-it-works[^"]*\.svg)"/g

const SVG_TITLE = /<title[^>]*>([^<]*)</g

const SCRIPT_TAG = '<script'

const REDUCED_MOTION = '@media (prefers-reduced-motion:reduce)'

const SITE_LOGO = /class="site-title[^"]*"[^>]*>\s*<img[^>]*src="([^"]+\.svg)"/g

const BRAND_GROUND = '#121418'

const BUILT_ASSETS = new URL('_astro/', BUILT_SITE)

const STYLESHEET = '.css'

const HERO_SEAL = /class="hero"[^>]*>\s*<img[^>]*src="([^"]+\.svg)"/g

const HERO_LANGUAGE = /<a class="hero-language" href="([^"]+)"/g

const COVER_TYPEFACES = ['space-grotesk', 'jetbrains-mono']

const WEB_FONT = '.woff2'

const VECTORS_FILE = `${SITE.repository}/blob/main/spec/vectors/v1.json`

const USE_CASE_FORM = `${SITE.repository}/issues/new?template=use-case.yml`

const LIMITS_PAGE = `${SITE.base}/concepts/limits/`

const GET_STARTED = /<a class="sl-link-button[^"]*primary" href="([^"]+)"/g

const HEADER_DOCS_LINK = new RegExp(
  `<a class="docs-link" href="([^"]+)"[^>]*>${DOCS_LINK.label}<`,
  'g',
)

const HEADER_PAGES = [
  HOME_PAGE,
  QUICK_START_PAGE,
  builtPageAt('guides/expiry/'),
  SPECIFICATION_PAGE,
]

const captured = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(([, value = '']) => value)

const sectionsOf = (markdown: string) =>
  markdown
    .split(LINE_BREAK)
    .filter((line) => SECTION_HEADING.test(line))
    .map((line) => line.replace(SECTION_HEADING, ''))

const pageCodeLanguages = new Map([
  ['getting-started/use-cases/', []],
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
  ['specification/', []],
  ['specification/vectors/', []],
])

describe('the built site', () => {
  it('titles the home page with the site title once, before what lacre does', () => {
    const [title = ''] = captured(builtPage(HOME_PAGE), DOCUMENT_TITLE)

    expect(title).toMatch(new RegExp(`^${SITE.title}: [^|]+$`))
  })

  it('shows the how-it-works infographic on the home page, with its alt text', () => {
    const page = builtPage(HOME_PAGE)
    const sources = captured(page, INFOGRAPHIC_SOURCE)

    expect(page).toContain(`alt="${HOW_IT_WORKS_ALT}"`)
    expect(sources).toHaveLength(1)
    expect(
      sources.every((source) =>
        existsSync(new URL(source.slice(`${SITE.base}/`.length), BUILT_SITE)),
      ),
    ).toBe(true)
  })

  it('draws the infographic with no script, titled with its alt text, and still for readers who ask for reduced motion', () => {
    const [source = ''] = captured(builtPage(HOME_PAGE), INFOGRAPHIC_SOURCE)
    const image = builtPage(new URL(source.slice(`${SITE.base}/`.length), BUILT_SITE))

    expect(captured(image, SVG_TITLE)).toEqual([HOW_IT_WORKS_ALT])
    expect(image).not.toContain(SCRIPT_TAG)
    expect(image).toContain(REDUCED_MOTION)
  })

  it('shows the seal as the logo, next to the title', () => {
    const logos = captured(builtPage(HOME_PAGE), SITE_LOGO)

    expect(logos).toHaveLength(1)
    expect(
      logos.every((logo) => existsSync(new URL(logo.slice(`${SITE.base}/`.length), BUILT_SITE))),
    ).toBe(true)
  })

  it('opens the hero of the home page with the seal and the title, as the cover does', () => {
    const page = builtPage(HOME_PAGE)
    const images = captured(page, HERO_SEAL)

    expect(captured(page, PAGE_TITLE)).toEqual([SITE.title])

    expect(images).toHaveLength(1)
    expect(
      images.every((image) => existsSync(new URL(image.slice(`${SITE.base}/`.length), BUILT_SITE))),
    ).toBe(true)
  })

  it('links the page of every language from the hero of the home page', () => {
    expect(captured(builtPage(HOME_PAGE), HERO_LANGUAGE)).toEqual(
      Object.values(Language).map((language) => `${SITE.base}/languages/${language}/`),
    )
  })

  it('serves the typefaces of the cover from the site itself', () => {
    const assets = readdirSync(BUILT_ASSETS)

    expect(
      COVER_TYPEFACES.every((typeface) =>
        assets.some((file) => file.startsWith(typeface) && file.endsWith(WEB_FONT)),
      ),
    ).toBe(true)
  })

  it('paints the dark theme on the ground color of the infographic', () => {
    const [source = ''] = captured(builtPage(HOME_PAGE), INFOGRAPHIC_SOURCE)
    const image = builtPage(new URL(source.slice(`${SITE.base}/`.length), BUILT_SITE))
    const stylesheets = readdirSync(BUILT_ASSETS)
      .filter((file) => file.endsWith(STYLESHEET))
      .map((file) => builtPage(new URL(file, BUILT_ASSETS)))

    expect(image).toContain(`fill="${BRAND_GROUND}"`)
    expect(
      stylesheets.some((stylesheet) => stylesheet.includes(`--sl-color-black:${BRAND_GROUND}`)),
    ).toBe(true)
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

  it('renders SPEC.md under its own title, with each of its sections in the table of contents', () => {
    const source = readFileSync(SPECIFICATION_SOURCE, TEXT_ENCODING)
    const page = builtPage(SPECIFICATION_PAGE)

    expect(captured(page, PAGE_TITLE)).toEqual([specificationPage(source).title])
    expect(new Set(captured(page, TABLE_OF_CONTENTS_ENTRY))).toEqual(
      new Set([TABLE_OF_CONTENTS_TOP, ...sectionsOf(source)]),
    )
  })

  it('links the docs from the header, on the home page and the docs pages, to the page of Get started', () => {
    const [getStarted = ''] = captured(builtPage(HOME_PAGE), GET_STARTED)

    expect(
      HEADER_PAGES.map((page) => new Set(captured(builtPage(page), HEADER_DOCS_LINK))),
    ).toEqual(HEADER_PAGES.map(() => new Set([getStarted])))
  })

  it('links the use cases page from the home page', () => {
    expect(builtPage(HOME_PAGE)).toContain(`href="${SITE.base}/${USE_CASES_PATH}"`)
  })

  it('sends the jobs that need state from the use cases page to the page on what lacre cannot do', () => {
    expect(builtPage(USE_CASES_PAGE)).toContain(`href="${LIMITS_PAGE}"`)
  })

  it('invites readers to propose a use case through an issue form of the repository', () => {
    expect(builtPage(USE_CASES_PAGE)).toContain(`href="${USE_CASE_FORM}"`)
    expect(existsSync(USE_CASE_FORM_SOURCE)).toBe(true)
  })

  it('links the test vectors file of the repository from the vectors page', () => {
    expect(builtPage(VECTORS_PAGE)).toContain(`href="${VECTORS_FILE}"`)
  })

  it.each([...pageCodeLanguages])(
    'shows the code blocks of %s, examples in seven languages',
    (path, languages) => {
      expect(codeLanguagesOf(builtPageAt(path))).toEqual(languages)
    },
  )
})
