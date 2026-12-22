import type { SealableObject } from '@gn0m0-dei/lacre'

const grid: SealableObject = Object.freeze({
  status: Object.freeze(['active', 'pending']),
  category: Object.freeze(['lamps', 'desks']),
  price: Object.freeze({ min: 20, max: 150.5 }),
  createdFrom: '2026-01-01',
  search: 'desk lamp',
  sort: '-createdAt',
  owner: '0190a6e2-7c3b-7d4e-8f50-61728394a5b6',
  page: 3,
})

export const BENCH = Object.freeze({
  passphrase: 'bench-only-passphrase',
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
  grid,
  shortList: 10,
  longList: 50,
  highestId: 100_000,
  uuid: Object.freeze({
    digits: 32,
    radix: 16,
    groups: /^(.{8})(.{4})(.{4})(.{4})(.{12})$/,
    hyphenated: '$1-$2-$3-$4-$5',
  }),
  numberLocale: 'en-US',
  integerFormat: Object.freeze({ maximumFractionDigits: 0 }),
  lineBreak: '\n',
  paragraphBreak: '\n\n',
  table: Object.freeze({
    rowStart: '| ',
    cellSeparator: ' | ',
    rowEnd: ' |',
    delimiter: '-',
    minimumDelimiterLength: 3,
  }),
})
