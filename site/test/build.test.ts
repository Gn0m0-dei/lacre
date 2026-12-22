import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { assert, describe, expect, it } from 'vite-plus/test'
import { DOCS_LINK, PLAYGROUND_LINK } from '#config/header.ts'
import { INSTALL, RUST_DEV_PROFILE } from '#config/install.ts'
import { LANGUAGES } from '#config/languages.ts'
import { Language } from '#config/languages.model.ts'
import { REDIRECTS } from '#config/redirects.ts'
import { SITE } from '#config/site.ts'
import { specificationPage } from '#helpers/specification.ts'
import { LETTER_IDS } from '#letter/letter.config.ts'
import { Ending } from '#letter/letter.model.ts'
import { LETTER_TEXT, STORIES } from '#letter/story.config.ts'
import { PLAYGROUND_IDS } from '#playground/page.config.ts'
import {
  ATTRIBUTE_END,
  BUILD_FIRST,
  BUILT_SITE,
  builtPageAt,
  CODE_LANGUAGE_ATTRIBUTE,
  HOME_PAGE,
  INFOGRAPHIC_SOURCE,
  INSTALL_PAGE,
  NOT_FOUND_PAGE,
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

const languagePage = (language: Language) => [
  ...installFormatsOf(language),
  LANGUAGES[language].lang,
]

const PAGE_TITLE = /<h1[^>]*>([^<]*)</g
const DOCUMENT_TITLE = /<title>([^<]*)<\/title>/g

const TABLE_OF_CONTENTS_ENTRY = /<span style="--depth: \d+;"[^>]*>([^<]*)</g

const TABLE_OF_CONTENTS_TOP = 'Overview'

const SECTION_HEADING = /^#{2,3} /

const LINE_BREAK = '\n'

const INFOGRAPHIC_NAME = 'how-it-works.'

const LETTER_SCENE = new RegExp(`<div (id="${LETTER_IDS.scene}"[^>]*)>`, 'g')

const LETTER_SENTENCE = new RegExp(`<p id="${LETTER_IDS.sentence}"[^>]*>([^<]*)<`, 'g')

const LETTER_STATUS = new RegExp(`<p (id="${LETTER_IDS.status}"[^>]*></p>)`, 'g')

const LETTER_BUTTON =
  /<button (?=[^>]*data-ending="([^"]+)")(?=[^>]*type="button")(?=[^>]*aria-pressed="(true|false)")/g

const HIDDEN_WITHOUT_SCRIPT = /@media \(scripting: ?none\) ?\{[^}]*\{ ?display: ?none;? ?\}/

const STATION_LINE = /<p[^>]*class="(?:name|role)[^"]*"[^>]*>([^<]*)</g

const HOME_SECTIONS = [LETTER_IDS.scene, 'why-lacre', 'quick-start', 'what-it-is-for', 'install']

const SITE_LOGO = /class="site-title[^"]*"[^>]*>\s*<img[^>]*src="([^"]+\.svg)"/g

const BRAND_GROUND = '#121418'

const BUILT_ASSETS = new URL('_astro/', BUILT_SITE)

const STYLESHEET = '.css'

const HERO_SEAL = /class="hero"[^>]*>\s*<img[^>]*src="([^"]+\.svg)"/g

const HERO_LANGUAGE = /<a class="hero-language" href="([^"]+)"/g

const COVER_TYPEFACES = ['space-grotesk', 'jetbrains-mono']

const WEB_FONT = '.woff2'

const VECTORS_FILE = `${SITE.repository}/blob/main/spec/vectors/v2.json`

const USE_CASE_FORM = `${SITE.repository}/issues/new?template=use-case.yml`

const LIMITS_PAGE = `${SITE.base}/concepts/limits/`

const GET_STARTED = /<a class="sl-link-button[^"]*primary" href="([^"]+)"/g

const HEADER_DOCS_LINK = new RegExp(
  `<a class="docs-link" href="([^"]+)"[^>]*>${DOCS_LINK.label}<`,
  'g',
)

const HEADER_PLAYGROUND_LINK = new RegExp(
  `<a class="playground-link" href="([^"]+)"[^>]*>${PLAYGROUND_LINK.label}<`,
  'g',
)

const HEADER_PAGES = [
  HOME_PAGE,
  QUICK_START_PAGE,
  builtPageAt('guides/expiry/'),
  SPECIFICATION_PAGE,
]

const PAGES_WITHOUT_SIDEBAR = [HOME_PAGE, NOT_FOUND_PAGE, builtPageAt('playground/')]

const SIDEBAR_ATTRIBUTE = /<html[^>]*\sdata-has-sidebar/

const NARROW_SCREEN_STYLES =
  /@media ?\((?:max-width: ?|width ?<= ?)49\.99rem\) ?\{((?:[^{}]*\{[^{}]*\})*)\}/g

const HEADER_LINKS_SHOWN =
  /:root:not\(\[data-has-sidebar\]\) \.right-group ?\{ ?display: ?flex;? ?\}/

const HIDDEN_RULE = /([^{}]+)\{ ?display: ?none;? ?\}/g

const PLAYGROUND_MESSAGE = new RegExp(`<p (id="${PLAYGROUND_IDS.status}"[^>]*)>`, 'g')

const HEADER_LINK_CLASSES = /docs-link|playground-link|\.social-icons\s*$/

const EXAMPLE_ON_HOME = 'class="primitives"'

const redirectTo = (target: string) => `<meta http-equiv="refresh" content="0;url=${target}">`

const MAIN_START = '<main'

const WEB_PAGE = '.html'

const PLAYGROUND_HREF = new RegExp(`href="(${PLAYGROUND_LINK.href})"`, 'g')

const REMOVED_FEATURES =
  /codec|keyring|idSet|id-set|sign mode|seal mode|reissue|rotation|master key|clockTolerance|vectors\/v1|LACRE_MASTER_KEY/i

const captured = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(([, value = '']) => value)

const mainOf = (page: URL) => {
  const [, main = ''] = builtPage(page).split(MAIN_START)
  return main
}

const builtStyles = () =>
  readdirSync(BUILT_ASSETS)
    .filter((file) => file.endsWith(STYLESHEET))
    .map((file) => builtPage(new URL(file, BUILT_ASSETS)))
    .join(LINE_BREAK)

const sectionsOf = (markdown: string) =>
  markdown
    .split(LINE_BREAK)
    .filter((line) => SECTION_HEADING.test(line))
    .map((line) => line.replace(SECTION_HEADING, ''))

const pageCodeLanguages = new Map([
  ['getting-started/use-cases/', []],
  ['guides/values/', []],
  ['guides/expiry/', exampleLanguages],
  ['guides/purposes/', exampleLanguages],
  ['guides/passphrases/', exampleLanguages],
  ['guides/errors/', exampleLanguages],
  ['concepts/how-it-works/', [SHELL]],
  ['concepts/threat-model/', []],
  ['concepts/limits/', []],
  ['concepts/compared-with/', []],
  ['languages/typescript/', languagePage(Language.TypeScript)],
  ['languages/python/', languagePage(Language.Python)],
  ['languages/go/', languagePage(Language.Go)],
  ['languages/dotnet/', [...languagePage(Language.DotNet), LANGUAGES[Language.DotNet].lang]],
  [
    'languages/rust/',
    [...installFormatsOf(Language.Rust), RUST_DEV_PROFILE.format, LANGUAGES[Language.Rust].lang],
  ],
  ['languages/java/', languagePage(Language.Java)],
  ['languages/php/', languagePage(Language.Php)],
  ['specification/', [PLAIN_TEXT, PLAIN_TEXT]],
  ['specification/vectors/', []],
])

describe('the built site', () => {
  it('titles the home page with the site title once, before what lacre does', () => {
    const [title = ''] = captured(builtPage(HOME_PAGE), DOCUMENT_TITLE)

    expect(title).toMatch(new RegExp(`^${SITE.title}: [^|]+$`))
  })

  it('shows the letter on the home page, closed and with its sentence before any script runs', () => {
    const page = builtPage(HOME_PAGE)
    const [scene = ''] = captured(page, LETTER_SCENE)

    expect(scene).toContain('aria-hidden="true"')
    expect(scene).toContain('data-wax="whole"')
    expect(scene).toContain('data-paper="inside"')
    expect(captured(page, LETTER_SENTENCE)).toEqual([LETTER_TEXT.closed])
  })

  it('says who does what: your server makes the link, the browser keeps it, your server opens it', () => {
    expect(captured(builtPage(HOME_PAGE), STATION_LINE)).toEqual([
      'Your server',
      'makes the link',
      'The browser',
      'keeps the link, cannot read it',
      'Your server',
      'opens the link',
    ])
  })

  it('offers the four endings as buttons, the first one chosen, and an empty status', () => {
    const page = builtPage(HOME_PAGE)
    const buttons = [...page.matchAll(LETTER_BUTTON)].map(([, ending, pressed]) => [
      ending,
      pressed,
    ])
    const [status = ''] = captured(page, LETTER_STATUS)

    expect(buttons).toEqual(
      Object.values(Ending).map((ending) => [ending, String(ending === Ending.Arrives)]),
    )
    expect(Object.values(STORIES).filter(({ label }) => !page.includes(label))).toEqual([])
    expect(status).toContain('role="status"')
    expect(`${page}${builtStyles()}`).toMatch(HIDDEN_WITHOUT_SCRIPT)
  })

  it('orders the home page: the playground link, the letter, the reasons and the rest', () => {
    const main = mainOf(HOME_PAGE)
    const places = [
      `href="${PLAYGROUND_LINK.href}">encrypt`,
      ...HOME_SECTIONS.map((id) => `id="${id}"`),
    ].map((mark) => main.indexOf(mark))

    expect(places).not.toContain(-1)
    expect(places).toEqual(places.toSorted((first, second) => first - second))
  })

  it('leaves the infographic to the README', () => {
    expect(builtPage(HOME_PAGE)).not.toContain(INFOGRAPHIC_NAME)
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
    const image = readFileSync(INFOGRAPHIC_SOURCE, TEXT_ENCODING)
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

  it('shows the passphrase and then the quick start on the quick start page, in seven languages', () => {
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

  it('links the playground from the header of every page, the home page and the quick start', () => {
    expect(
      HEADER_PAGES.map((page) => new Set(captured(builtPage(page), HEADER_PLAYGROUND_LINK))),
    ).toEqual(HEADER_PAGES.map(() => new Set([PLAYGROUND_LINK.href])))
    expect(
      [HOME_PAGE, QUICK_START_PAGE].map(
        (page) => captured(mainOf(page), PLAYGROUND_HREF).length > 0,
      ),
    ).toEqual([true, true])
  })

  it('shows the docs and the playground in the header of a narrow screen, on the pages with no menu', () => {
    const narrowStyles = captured(builtStyles(), NARROW_SCREEN_STYLES).join(LINE_BREAK)
    const hidden = captured(narrowStyles, HIDDEN_RULE).flatMap((selectors) => selectors.split(','))

    expect(narrowStyles).toMatch(HEADER_LINKS_SHOWN)
    expect(hidden.filter((selector) => HEADER_LINK_CLASSES.test(selector))).toEqual([])
    expect(PAGES_WITHOUT_SIDEBAR.filter((page) => SIDEBAR_ATTRIBUTE.test(builtPage(page)))).toEqual(
      [],
    )
    expect(
      PAGES_WITHOUT_SIDEBAR.map((page) => [
        captured(builtPage(page), HEADER_DOCS_LINK),
        captured(builtPage(page), HEADER_PLAYGROUND_LINK),
      ]),
    ).toEqual(PAGES_WITHOUT_SIDEBAR.map(() => [[DOCS_LINK.href], [PLAYGROUND_LINK.href]]))
  })

  it('keeps the messages of the playground, which can quote what you type, away from translators', () => {
    const [message = ''] = captured(builtPage(builtPageAt('playground/')), PLAYGROUND_MESSAGE)

    expect(message).toContain('translate="no"')
  })

  it('sends the pages of version 1 that no longer exist to the ones that replace them', () => {
    expect(
      Object.entries(REDIRECTS).filter(
        ([path, target]) =>
          !builtPage(builtPageAt(`${path.slice(1)}/`)).includes(redirectTo(target)) ||
          !existsSync(builtPageAt(target.slice(`${SITE.base}/`.length))),
      ),
    ).toEqual([])
    expect(Object.keys(REDIRECTS)).toEqual([
      '/guides/codecs',
      '/guides/constant-length',
      '/guides/keys-and-rotation',
      '/guides/sign-or-seal',
      '/guides/writing-a-codec',
    ])
  })

  it('sends readers of a page that does not exist to the docs, without the example of the home page', () => {
    const page = builtPage(NOT_FOUND_PAGE)

    expect(captured(page, GET_STARTED)).toEqual([DOCS_LINK.href])
    expect(page).not.toContain(EXAMPLE_ON_HOME)
    expect(builtPage(HOME_PAGE)).toContain(EXAMPLE_ON_HOME)
  })

  it('has no page for a feature that lacre no longer has', () => {
    const pages = readdirSync(BUILT_SITE, { recursive: true, encoding: TEXT_ENCODING })
      .filter((file) => file.endsWith(WEB_PAGE))
      .map((file) => [file, mainOf(new URL(file, BUILT_SITE))])

    expect(
      pages.filter(([, main = '']) => REMOVED_FEATURES.test(main)).map(([file]) => file),
    ).toEqual([])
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
