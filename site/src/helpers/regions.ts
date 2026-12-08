import { REGION, REGION_MESSAGES } from './regions.config.ts'
import type { OpenRegion, RegionScan } from './regions.model.ts'

const located = (file: string, line: number) => `${file}:${line}`

const hasContent = (text: string) => text.trim() !== ''

const indentationOf = (text: string) => text.slice(0, text.length - text.trimStart().length)

const sharedPrefix = (left: string, right: string) => {
  const firstDifference = left.split('').findIndex((character, index) => character !== right[index])
  return firstDifference === -1 ? left : left.slice(0, firstDifference)
}

const withoutBlankEdges = (lines: readonly string[]) => {
  const first = lines.findIndex(hasContent)
  const last = lines.findLastIndex(hasContent)
  return first === -1 ? [] : lines.slice(first, last + 1)
}

const dedented = (lines: readonly string[]) => {
  const content = withoutBlankEdges(lines)
  const indentations = content.filter(hasContent).map(indentationOf)
  const [first = ''] = indentations
  const shared = indentations.reduce(sharedPrefix, first)
  return content.map((text) => text.slice(shared.length)).join(REGION.newline)
}

const opened = (scan: RegionScan, id: string, where: string, line: number): RegionScan => {
  if (scan.open) {
    throw new Error(REGION_MESSAGES.nested(where, id, scan.open.id))
  }
  if (!REGION.id.test(id)) {
    throw new Error(REGION_MESSAGES.invalidId(where, id))
  }
  const open: OpenRegion = { id, line, lines: [] }
  return { open, segments: scan.segments }
}

const closed = (scan: RegionScan, where: string): RegionScan => {
  if (!scan.open) {
    throw new Error(REGION_MESSAGES.stray(where))
  }
  const { id, lines } = scan.open
  const earlier = scan.segments.get(id) ?? []
  return { segments: new Map(scan.segments).set(id, [...earlier, dedented(lines)]) }
}

const continued = (scan: RegionScan, text: string): RegionScan =>
  scan.open
    ? { open: { ...scan.open, lines: [...scan.open.lines, text] }, segments: scan.segments }
    : scan

const scanned =
  (file: string) =>
  (scan: RegionScan, text: string, index: number): RegionScan => {
    const line = index + 1
    const where = located(file, line)
    const start = REGION.start.exec(text)
    if (start) {
      const [, id = ''] = start
      return opened(scan, id, where, line)
    }
    if (REGION.end.test(text)) {
      return closed(scan, where)
    }
    return continued(scan, text)
  }

export const regionsOf = (source: string, file: string): ReadonlyMap<string, string> => {
  const empty: RegionScan = { segments: new Map() }
  const scan = source.split(REGION.lineBreak).reduce(scanned(file), empty)
  if (scan.open) {
    throw new Error(REGION_MESSAGES.unclosed(located(file, scan.open.line), scan.open.id))
  }
  return new Map(
    [...scan.segments].map(([id, segments]) => [id, segments.join(REGION.segmentSeparator)]),
  )
}
