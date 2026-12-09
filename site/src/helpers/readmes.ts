import type { InstallBlock } from '#config/install.model.ts'
import { Language } from '#config/languages.model.ts'
import { SITE } from '#config/site.ts'
import { linkProblems } from './links.ts'
import { README } from './readmes.config.ts'
import { ReadmeProblem } from './readmes.model.ts'
import type {
  FencedBlock,
  FenceScan,
  OpenFence,
  Readme,
  ReadmeFinding,
  ReadmeSources,
} from './readmes.model.ts'
import { REGION } from './regions.config.ts'

const hasContent = (text: string) => text.trim() !== ''

const captured = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map(([, value = '']) => value)

const findingAt =
  (readme: Readme, line: number, problem: ReadmeProblem) =>
  (subject: string): ReadmeFinding => ({ file: readme.file, line, problem, subject })

const isClosing = (open: OpenFence, text: string) => {
  const fence = text.trim()
  return fence.startsWith(open.fence) && fence.replaceAll(open.fence.charAt(0), '') === ''
}

const withoutIndentation = (open: OpenFence, text: string) =>
  text.startsWith(open.indentation) ? text.slice(open.indentation.length) : text.trimStart()

const closed = (scan: FenceScan, open: OpenFence): FenceScan => {
  const block: FencedBlock = {
    code: open.lines.join(REGION.newline),
    format: open.format,
    line: open.line,
  }
  return { blocks: [...scan.blocks, block] }
}

const continued = (scan: FenceScan, open: OpenFence, text: string): FenceScan => {
  if (isClosing(open, text)) {
    return closed(scan, open)
  }
  const lines = [...open.lines, withoutIndentation(open, text)]
  return { blocks: scan.blocks, open: { ...open, lines } }
}

const scanned = (scan: FenceScan, text: string, index: number): FenceScan => {
  if (scan.open) {
    return continued(scan, scan.open, text)
  }
  const fence = README.fenceOpen.exec(text)
  if (!fence) {
    return scan
  }
  const [, indentation = '', mark = '', format = ''] = fence
  const open: OpenFence = { fence: mark, format, indentation, line: index + 1, lines: [] }
  return { blocks: scan.blocks, open }
}

const fencedBlocks = (lines: readonly string[]) => {
  const empty: FenceScan = { blocks: [] }
  const scan = lines.reduce(scanned, empty)
  return scan.open ? closed(scan, scan.open).blocks : scan.blocks
}

const markerAbove = (lines: readonly string[], block: FencedBlock) => {
  const above = lines.slice(0, block.line - 1).findLast(hasContent) ?? ''
  const [, id = ''] = README.marker.exec(above) ?? []
  return id
}

const isPlainText = (block: FencedBlock) => README.plainFormats.includes(block.format)

const isInstallCommand = (install: readonly InstallBlock[], block: FencedBlock) =>
  install.some(({ code, format }) => code === block.code && format === block.format)

const exampleFindings = (
  readme: Readme,
  sources: ReadmeSources,
  block: FencedBlock,
  id: string,
): readonly ReadmeFinding[] => {
  const region = sources.examples.get(readme.language)?.get(id)
  if (region === undefined) {
    return [findingAt(readme, block.line, ReadmeProblem.UnknownExample)(id)]
  }
  return region === block.code
    ? []
    : [findingAt(readme, block.line, ReadmeProblem.ChangedExample)(id)]
}

const blockFindings =
  (readme: Readme, sources: ReadmeSources, lines: readonly string[]) =>
  (block: FencedBlock): readonly ReadmeFinding[] => {
    const id = markerAbove(lines, block)
    const isMarked = id !== ''
    if (isMarked) {
      return exampleFindings(readme, sources, block, id)
    }
    const isAllowed =
      isPlainText(block) || isInstallCommand(sources.install[readme.language], block)
    return isAllowed
      ? []
      : [findingAt(readme, block.line, ReadmeProblem.UnmarkedCode)(block.format)]
  }

const rowLanguage = (text: string) =>
  Object.values(Language).find((language) => text.includes(`${README.languagePages}${language}/`))

const installLines = (install: readonly InstallBlock[]) =>
  new Set(install.flatMap(({ code }) => code.split(REGION.newline).map((line) => line.trim())))

const installFindings =
  (readme: Readme, sources: ReadmeSources) =>
  (text: string, index: number): readonly ReadmeFinding[] => {
    const language = rowLanguage(text)
    if (!README.tableRow.test(text) || language === undefined) {
      return []
    }
    const allowed = installLines(sources.install[language])
    return captured(text, README.codeSpan)
      .filter((span) => !allowed.has(span))
      .map(findingAt(readme, index + 1, ReadmeProblem.ChangedInstallLine))
  }

const siteLinksOf = (text: string) =>
  text
    .split(README.sitePrefix)
    .slice(1)
    .map((rest) => {
      const [path = ''] = rest.split(README.urlEnd)
      return path
    })

const isBroken = (sources: ReadmeSources, path: string) =>
  linkProblems(sources.site, SITE.base, '', `${SITE.base}${path}`).length > 0

const linkFindings =
  (readme: Readme, sources: ReadmeSources) =>
  (text: string, index: number): readonly ReadmeFinding[] =>
    siteLinksOf(text)
      .filter((path) => isBroken(sources, path))
      .map((path) => `${README.sitePrefix}${path}`)
      .map(findingAt(readme, index + 1, ReadmeProblem.BrokenSiteLink))

const isPortReadme = (readme: Readme) => readme.language !== Language.TypeScript

const linkTargetsOf = (text: string) =>
  README.linkTargets.flatMap((pattern) => captured(text, pattern))

const isRelative = (target: string) => !README.absoluteOrAnchor.test(target)

const leavesPort = (target: string) => target.startsWith(README.parentPath)

const isUnfollowable = (readme: Readme) => (isPortReadme(readme) ? leavesPort : isRelative)

const relativeLinkFindings =
  (readme: Readme) =>
  (text: string, index: number): readonly ReadmeFinding[] =>
    linkTargetsOf(text)
      .filter(isUnfollowable(readme))
      .map(findingAt(readme, index + 1, ReadmeProblem.RelativeLink))

export const readmeFindings = (
  readme: Readme,
  sources: ReadmeSources,
): readonly ReadmeFinding[] => {
  const lines = readme.text.split(REGION.lineBreak)
  return [
    ...fencedBlocks(lines).flatMap(blockFindings(readme, sources, lines)),
    ...lines.flatMap(installFindings(readme, sources)),
    ...lines.flatMap(linkFindings(readme, sources)),
    ...lines.flatMap(relativeLinkFindings(readme)),
  ]
}
