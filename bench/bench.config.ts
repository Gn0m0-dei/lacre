import type { Dataset } from './bench.model.js'

const fiftyOfHundredThousand: Dataset = Object.freeze({ count: 50, catalog: 100_000 })

const datasets: readonly Dataset[] = Object.freeze([
  Object.freeze({ count: 10, catalog: 10_000 }),
  fiftyOfHundredThousand,
  Object.freeze({ count: 200, catalog: 1_000_000 }),
])

export const BENCH = Object.freeze({
  seed: 2026,
  mulberry32: Object.freeze({
    increment: 0x6d2b79f5,
    firstShift: 15,
    secondShift: 7,
    thirdShift: 14,
    firstOddMask: 1,
    secondOddMask: 61,
    range: 0x1_0000_0000,
  }),
  datasets,
  latencyDataset: fiftyOfHundredThousand,
  demoKey: Object.freeze({ id: 0, length: 32 }),
  purpose: 'favorites',
  numberLocale: 'en-US',
  integerFormat: Object.freeze({ maximumFractionDigits: 0 }),
  lineBreak: '\n',
  paragraphBreak: '\n\n',
  table: Object.freeze({
    datasetSeparator: ' of ',
    rowStart: '| ',
    cellSeparator: ' | ',
    rowEnd: ' |',
    delimiter: '-',
    minimumDelimiterLength: 3,
  }),
})
