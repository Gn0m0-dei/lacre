import { statistics } from 'fast-check'
import type { Arbitrary } from 'fast-check'

export const sampledLabels = (
  labelled: Arbitrary<readonly string[]>,
  numRuns: number,
  suffix: RegExp,
) => {
  const lines: string[] = []
  statistics(labelled, (labels) => [...labels], {
    numRuns,
    logger: (line) => {
      lines.push(line)
    },
  })
  return lines.map((line) => line.replace(suffix, ''))
}
