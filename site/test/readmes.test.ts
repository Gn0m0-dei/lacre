import { existsSync, readFileSync } from 'node:fs'
import { assert, describe, expect, it } from 'vite-plus/test'
import { HOW_IT_WORKS_ALT } from '#config/home.ts'
import { INSTALL } from '#config/install.ts'
import type { InstallBlock } from '#config/install.model.ts'
import { Language } from '#config/languages.model.ts'
import { SITE } from '#config/site.ts'
import type { BuiltSite } from '#helpers/links.model.ts'
import { readmeFindings } from '#helpers/readmes.ts'
import { ReadmeProblem } from '#helpers/readmes.model.ts'
import type { Readme, ReadmeFinding, ReadmeSources } from '#helpers/readmes.model.ts'
import { EXAMPLE_SOURCES } from '#helpers/sources.ts'
import {
  BUILD_FIRST,
  BUILT_SITE,
  builtSite,
  REPOSITORY_ROOT,
  TEXT_ENCODING,
} from '#test/built-site.fixtures.ts'

const ROOT_README = 'README.md'

const QUICK_START = 'quick-start'

const FENCE = '```'

const LF = '\n'

const CRLF = '\r\n'

const SITE_ROOT = `${SITE.origin}${SITE.base}`

const languagePage = (language: Language) => `${SITE_ROOT}/languages/${language}/`

const QUICK_START_LINES = [
  'const token = await encode([5, 12, 87], options)',
  'const result = await decode(token, options)',
]

const LINE_BREAKS = [
  ['LF', LF],
  ['CRLF', CRLF],
]

const readmeFile = (language: Language) =>
  language === Language.TypeScript ? ROOT_README : `ports/${language}/README.md`

const PORTS = Object.values(Language).filter((language) => language !== Language.TypeScript)

const PORT_SECTIONS = ['Requirements', 'Install', 'Quick start', 'Documentation']

const REASONS_SECTION = 'Why lacre'

const ROOT_SECTIONS = [
  REASONS_SECTION,
  'Use cases',
  'Quick start',
  'Install',
  'Documentation',
  'License',
]

const SECTION_HEADING = /^## (.+)$/gm

const SECTION_START = '\n## '

const REPOSITORY_FILES = 'https://github.com/Gn0m0-dei/lacre/blob/main/'

const REPOSITORY_ASSETS = 'https://raw.githubusercontent.com/Gn0m0-dei/lacre/main/.github/assets/'

const INFOGRAPHIC = `${REPOSITORY_ASSETS}how-it-works.svg`

const NO_DATABASE = /no database/i

const TABLE_ROW = '|'

const DETAIL_PAGES = [
  'getting-started/use-cases/',
  'guides/expiry/',
  'guides/keys-and-rotation/',
  'guides/constant-length/',
  'guides/errors/',
  'guides/writing-a-codec/',
  'concepts/threat-model/',
  'concepts/limits/',
  'concepts/compared-with/',
  'specification/',
]

const REPOSITORY_LINKS = ['SPEC.md', 'spec/vectors/v1.json', 'LICENSE'].map(
  (path) => `](${REPOSITORY_FILES}${path})`,
)

const USE_CASE_FORM = `${SITE.repository}/issues/new?template=use-case.yml`

const languagePages: ReadonlyMap<string, string> = new Map(
  Object.values(Language).map((language) => [
    `languages/${language}/index.html`,
    '<h2 id="install">Install</h2>',
  ]),
)

const fixturePages = new Map(languagePages).set('index.html', '<h2 id="why-lacre">Why lacre</h2>')

const fixtureSite: BuiltSite = { files: new Set(fixturePages.keys()), pages: fixturePages }

const fixtureSources: ReadmeSources = {
  examples: new Map([[Language.TypeScript, new Map([[QUICK_START, QUICK_START_LINES.join(LF)]])]]),
  install: INSTALL,
  site: fixtureSite,
}

const rootReadme = (lines: readonly string[], lineBreak: string): Readme => ({
  file: ROOT_README,
  language: Language.TypeScript,
  text: lines.join(lineBreak),
})

const PYTHON_README = readmeFile(Language.Python)

const SPEC_FROM_A_PORT = '../../SPEC.md'

const pythonReadme = (lines: readonly string[]): Readme => ({
  file: PYTHON_README,
  language: Language.Python,
  text: lines.join(LF),
})

const findingAt = (line: number, problem: ReadmeProblem, subject: string): ReadmeFinding => ({
  file: ROOT_README,
  line,
  problem,
  subject,
})

const readmeText = (language: Language) =>
  readFileSync(new URL(readmeFile(language), REPOSITORY_ROOT), TEXT_ENCODING)

const repositoryReadmes = () =>
  Object.values(Language).map((language): Readme => ({
    file: readmeFile(language),
    language,
    text: readmeText(language),
  }))

const fencedBlock = ({ code, format }: InstallBlock) => `${FENCE}${format}${LF}${code}${LF}${FENCE}`

const sectionsOf = (markdown: string) =>
  [...markdown.matchAll(SECTION_HEADING)].map(([, title = '']) => title)

const repositoryFindings = () => {
  assert.isTrue(existsSync(BUILT_SITE), BUILD_FIRST)
  const sources: ReadmeSources = { examples: EXAMPLE_SOURCES, install: INSTALL, site: builtSite() }
  return repositoryReadmes().flatMap((readme) => readmeFindings(readme, sources))
}

const rootReadmeText = () => readmeText(Language.TypeScript)

const sectionOf = (markdown: string, title: string) => {
  const [, rest = ''] = markdown.split(`${SECTION_START}${title}`)
  const [section = ''] = rest.split(SECTION_START)
  return section
}

describe('readmeFindings', () => {
  it.each(LINE_BREAKS)(
    'accepts a marked block that quotes its region, an install command and plain text, with %s line breaks',
    (_, lineBreak) => {
      const readme = rootReadme(
        [
          '# lacre',
          '',
          `<!-- example: ${QUICK_START} -->`,
          `${FENCE}ts`,
          ...QUICK_START_LINES,
          FENCE,
          '',
          `${FENCE}sh`,
          'pnpm add @gn0m0-dei/lacre',
          FENCE,
          '',
          `${FENCE}text`,
          'FgEBbPlhGjGXQtY-BG3sDfmFbPEu3vdJE6Y-BWtV8wj5gVzjCQo',
          FENCE,
          '',
          FENCE,
          'expired',
          FENCE,
        ],
        lineBreak,
      )

      expect(readmeFindings(readme, fixtureSources)).toEqual([])
    },
  )

  it.each(LINE_BREAKS)(
    'reports a marked block that differs from its region, and a marker that names no region, with %s line breaks',
    (_, lineBreak) => {
      const readme = rootReadme(
        [
          `<!-- example: ${QUICK_START} -->`,
          `${FENCE}ts`,
          'const token = await encode([5, 12], options)',
          FENCE,
          '',
          '<!-- example: quick-stat -->',
          `${FENCE}ts`,
          ...QUICK_START_LINES,
          FENCE,
        ],
        lineBreak,
      )

      expect(readmeFindings(readme, fixtureSources)).toEqual([
        findingAt(2, ReadmeProblem.ChangedExample, QUICK_START),
        findingAt(7, ReadmeProblem.UnknownExample, 'quick-stat'),
      ])
    },
  )

  it('reports code without a marker, and a shell block that is not an install command of its language', () => {
    const readme = rootReadme(
      [
        `${FENCE}python`,
        'token = encode([5, 12, 87], ID_SET, Mode.SEAL, keys, "favorites")',
        FENCE,
        '',
        `${FENCE}sh`,
        'openssl rand -base64 32',
        FENCE,
        '',
        `${FENCE}toml`,
        'lacre = "0.1"',
        FENCE,
        '',
        `<!-- example: ${QUICK_START} -->`,
        '',
        'Then decode it:',
        '',
        `${FENCE}ts`,
        ...QUICK_START_LINES,
        FENCE,
      ],
      LF,
    )

    expect(readmeFindings(readme, fixtureSources)).toEqual([
      findingAt(1, ReadmeProblem.UnmarkedCode, 'python'),
      findingAt(5, ReadmeProblem.UnmarkedCode, 'sh'),
      findingAt(9, ReadmeProblem.UnmarkedCode, 'toml'),
      findingAt(17, ReadmeProblem.UnmarkedCode, 'ts'),
    ])
  })

  it('reports a command in an install table row that is not a line of the install of its language', () => {
    const readme = rootReadme(
      [
        '| Language | Install | Guide |',
        '| --- | --- | --- |',
        `| Python | \`pip install lacre\` | [Python](${languagePage(Language.Python)}) |`,
        `| Rust | \`lacre = "0.1"\` under \`[dependencies]\` | [Rust](${languagePage(Language.Rust)}) |`,
        `| Go | \`go get github.com/Gn0m0-dei/lacre/ports/go@v1\` | [Go](${languagePage(Language.Go)}) |`,
      ],
      LF,
    )

    expect(readmeFindings(readme, fixtureSources)).toEqual([
      findingAt(
        5,
        ReadmeProblem.ChangedInstallLine,
        'go get github.com/Gn0m0-dei/lacre/ports/go@v1',
      ),
    ])
  })

  it('reports a link of a port README that leaves the port, which a registry page cannot follow', () => {
    const readme = pythonReadme([
      'The Python port of lacre.',
      '',
      `It follows [SPEC.md](${SPEC_FROM_A_PORT}) and runs [the vectors](${SITE.repository}/blob/main/spec/vectors/v1.json).`,
      `<a href="${SPEC_FROM_A_PORT}">SPEC.md</a>`,
      `[spec]: ${SPEC_FROM_A_PORT}`,
    ])
    const findings: readonly ReadmeFinding[] = [3, 4, 5].map((line) => ({
      file: PYTHON_README,
      line,
      problem: ReadmeProblem.RelativeLink,
      subject: SPEC_FROM_A_PORT,
    }))

    expect(readmeFindings(readme, fixtureSources)).toEqual(findings)
  })

  it('accepts a link of a port README that stays in the port', () => {
    const readme = pythonReadme(['See [the changelog](CHANGELOG.md) and [Install](#install).'])

    expect(readmeFindings(readme, fixtureSources)).toEqual([])
  })

  it('reports a relative link or image of the root README, which the npm page cannot follow', () => {
    const readme = rootReadme(
      [
        '![lacre](.github/assets/cover.svg)',
        'See [SPEC.md](SPEC.md) and [the vectors](spec/vectors/v1.json).',
        '[MIT](LICENSE).',
        `[Install](#install), [the repository](${SITE.repository}) and [SPEC.md](${REPOSITORY_FILES}SPEC.md).`,
        `![How lacre works](${INFOGRAPHIC})`,
        `See [SPEC.md](${SPEC_FROM_A_PORT}).`,
        '<img src="docs/cover.svg" alt="lacre"> and <a href=\'CONTRIBUTING.md\'>the guide</a>',
        `<img src="${INFOGRAPHIC}" alt="How lacre works"> and <a href="${SITE.repository}">the repository</a>`,
        '[spec]: SPEC.md',
        `[repository]: ${SITE.repository}`,
        '[mail]: mailto:security@example.invalid',
      ],
      LF,
    )

    expect(readmeFindings(readme, fixtureSources)).toEqual([
      findingAt(1, ReadmeProblem.RelativeLink, '.github/assets/cover.svg'),
      findingAt(2, ReadmeProblem.RelativeLink, 'SPEC.md'),
      findingAt(2, ReadmeProblem.RelativeLink, 'spec/vectors/v1.json'),
      findingAt(3, ReadmeProblem.RelativeLink, 'LICENSE'),
      findingAt(6, ReadmeProblem.RelativeLink, SPEC_FROM_A_PORT),
      findingAt(7, ReadmeProblem.RelativeLink, 'docs/cover.svg'),
      findingAt(7, ReadmeProblem.RelativeLink, 'CONTRIBUTING.md'),
      findingAt(9, ReadmeProblem.RelativeLink, 'SPEC.md'),
    ])
  })

  it('reports a link to a page or an anchor that the built site does not have', () => {
    const readme = rootReadme(
      [
        `[Why lacre](${SITE_ROOT}/#why-lacre)`,
        `[Install](${languagePage(Language.Python)}#install)`,
        `[Documentation](${SITE_ROOT})`,
        `[Expiry](${SITE_ROOT}/guides/expiry/)`,
        `See <${languagePage(Language.Python)}#keys>.`,
      ],
      LF,
    )

    expect(readmeFindings(readme, fixtureSources)).toEqual([
      findingAt(4, ReadmeProblem.BrokenSiteLink, `${SITE_ROOT}/guides/expiry/`),
      findingAt(5, ReadmeProblem.BrokenSiteLink, `${languagePage(Language.Python)}#keys`),
    ])
  })
})

describe('the READMEs of the repository', () => {
  it('quote their examples, install lines and site pages as the sources hold them', () => {
    expect(repositoryFindings()).toEqual([])
  })
})

describe('the root README', () => {
  it('holds only the sections the root README spec lists, in its order', () => {
    expect(sectionsOf(rootReadmeText())).toEqual(ROOT_SECTIONS)
  })

  it('shows the infographic with the alt text of the home page', () => {
    expect(rootReadmeText()).toContain(`![${HOW_IT_WORKS_ALT}](${INFOGRAPHIC})`)
  })

  it('writes its reasons in text, no database among them', () => {
    expect(sectionOf(rootReadmeText(), REASONS_SECTION)).toMatch(NO_DATABASE)
  })

  it('quotes the quick start example', () => {
    expect(rootReadmeText()).toContain(`<!-- example: ${QUICK_START} -->`)
  })

  it('links the page of every language from a row of its install table', () => {
    const rows = rootReadmeText()
      .split(LF)
      .filter((line) => line.startsWith(TABLE_ROW))

    expect(
      Object.values(Language).filter(
        (language) => !rows.some((row) => row.includes(languagePage(language))),
      ),
    ).toEqual([])
  })

  it('links the site pages that hold the detail, SPEC.md, the vectors, the use case form and the license', () => {
    const text = rootReadmeText()

    expect(DETAIL_PAGES.filter((page) => !text.includes(`${SITE_ROOT}/${page}`))).toEqual([])
    expect(REPOSITORY_LINKS.filter((link) => !text.includes(link))).toEqual([])
    expect(text).toContain(USE_CASE_FORM)
  })
})

describe.each(PORTS)('the README of the %s port', (language) => {
  it('holds only the sections the port README spec lists, in its order', () => {
    expect(sectionsOf(readmeText(language))).toEqual(PORT_SECTIONS)
  })

  it('quotes the quick start example', () => {
    expect(readmeText(language)).toContain(`<!-- example: ${QUICK_START} -->`)
  })

  it('shows the install of its language', () => {
    const text = readmeText(language)

    expect(INSTALL[language].map(fencedBlock).filter((block) => !text.includes(block))).toEqual([])
  })

  it('links its language page', () => {
    expect(readmeText(language)).toContain(languagePage(language))
  })
})
