import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assert, describe, expect, it } from 'vite-plus/test'
import { SITE } from '#config/site.ts'
import { brokenLinks } from '#helpers/links.ts'
import { LinkProblem } from '#helpers/links.model.ts'
import type { BrokenLink, BuiltSite } from '#helpers/links.model.ts'
import { BUILD_FIRST, BUILT_SITE, TEXT_ENCODING } from '#test/built-site.fixtures.ts'

const HOME = 'index.html'
const EXPIRY = 'guides/expiry/index.html'
const STYLESHEET = '_astro/site.css'

const fixtureSite = (pages: ReadonlyMap<string, string>): BuiltSite => ({
  files: new Set([...pages.keys(), STYLESHEET]),
  pages,
})

const builtSite = (): BuiltSite => {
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

describe('brokenLinks', () => {
  it('reports missing pages, missing anchors and links without the base', () => {
    const site = fixtureSite(
      new Map([
        [
          HOME,
          [
            '<span id="_top"></span>',
            '<link rel="stylesheet" href="/lacre/_astro/site.css">',
            '<a href="#_top">Top</a>',
            '<a href="/lacre/guides/expiry/">Expiry</a>',
            '<a href="/lacre/guides/expiry/#expires-in">Expires in</a>',
            '<a href="https://example.com/">Elsewhere</a>',
            '<a href="/lacre/guides/missing/">Missing</a>',
            '<a href="/lacre/guides/expiry/#nowhere">Nowhere</a>',
            '<a href="/guides/expiry/">No base</a>',
            '<a href="#nowhere">Nowhere here</a>',
          ].join('\n'),
        ],
        [EXPIRY, '<h2 id="expires-in">Expires in</h2>\n<a href="../errors/">Errors</a>'],
      ]),
    )

    const expected: readonly BrokenLink[] = [
      { href: '/lacre/guides/missing/', page: HOME, problem: LinkProblem.MissingPage },
      { href: '/lacre/guides/expiry/#nowhere', page: HOME, problem: LinkProblem.MissingAnchor },
      { href: '/guides/expiry/', page: HOME, problem: LinkProblem.MissingBase },
      { href: '#nowhere', page: HOME, problem: LinkProblem.MissingAnchor },
      { href: '../errors/', page: EXPIRY, problem: LinkProblem.MissingPage },
    ]
    expect(brokenLinks(site, SITE.base)).toEqual(expected)
  })

  it('finds no broken link in the built site', () => {
    assert.isTrue(existsSync(BUILT_SITE), BUILD_FIRST)

    expect(brokenLinks(builtSite(), SITE.base)).toEqual([])
  })
})
