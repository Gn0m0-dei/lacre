import { LINKS } from './links.config.ts'
import { LinkProblem } from './links.model.ts'
import type { BrokenLink, BuiltSite } from './links.model.ts'

const captured = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(([, value = '']) => value)

const anchorsOf = (html: string) => new Set(captured(html, LINKS.anchor))

const hrefsOf = (html: string) =>
  captured(html, LINKS.href)
    .map((href) => href.replaceAll(LINKS.encodedAmpersand, LINKS.ampersand))
    .filter((href) => href !== '' && !LINKS.external.test(href))

const isUnderBase = (href: string, base: string) =>
  !href.startsWith(LINKS.separator) || href === base || href.startsWith(`${base}${LINKS.separator}`)

const targetFile = (site: BuiltSite, path: string) => {
  if (path === '' || path.endsWith(LINKS.separator)) {
    return `${path}${LINKS.indexPage}`
  }
  const nested = `${path}${LINKS.separator}${LINKS.indexPage}`
  return !site.files.has(path) && site.files.has(nested) ? nested : path
}

export const linkProblems = (
  site: BuiltSite,
  base: string,
  page: string,
  href: string,
): readonly LinkProblem[] => {
  if (!isUnderBase(href, base)) {
    return [LinkProblem.MissingBase]
  }
  const resolved = new URL(href, new URL(`${base}${LINKS.separator}${page}`, LINKS.origin))
  const path = decodeURIComponent(resolved.pathname).slice(base.length + LINKS.separator.length)
  const target = targetFile(site, path)
  if (!site.files.has(target)) {
    return [LinkProblem.MissingPage]
  }
  const anchor = decodeURIComponent(resolved.hash.slice(LINKS.hashMark.length))
  const html = site.pages.get(target)
  return anchor !== '' && html !== undefined && !anchorsOf(html).has(anchor)
    ? [LinkProblem.MissingAnchor]
    : []
}

export const brokenLinks = (site: BuiltSite, base: string): readonly BrokenLink[] =>
  [...site.pages].flatMap(([page, html]) =>
    hrefsOf(html).flatMap((href) =>
      linkProblems(site, base, page, href).map((problem) => ({ href, page, problem })),
    ),
  )
