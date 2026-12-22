import { BENCH } from './bench.config.js'
import { SampleName, type Samples } from './bench.model.js'

const { mulberry32, uuid } = BENCH

const randomGenerator = (seed: number) => {
  let state = seed
  return () => {
    state = (state + mulberry32.increment) | 0
    const mixed = Math.imul(
      state ^ (state >>> mulberry32.firstShift),
      state | mulberry32.firstOddMask,
    )
    const remixed =
      mixed ^
      (mixed +
        Math.imul(mixed ^ (mixed >>> mulberry32.secondShift), mixed | mulberry32.secondOddMask))
    return ((remixed ^ (remixed >>> mulberry32.thirdShift)) >>> 0) / mulberry32.range
  }
}

const randomIds = (count: number) => {
  const random = randomGenerator(BENCH.seed)
  return Array.from({ length: count }, () => Math.ceil(random() * BENCH.highestId))
}

const randomUuids = (count: number) => {
  const random = randomGenerator(BENCH.seed)
  const randomDigit = () => Math.floor(random() * uuid.radix).toString(uuid.radix)
  const randomUuid = () =>
    Array.from({ length: uuid.digits }, randomDigit).join('').replace(uuid.groups, uuid.hyphenated)
  return Array.from({ length: count }, randomUuid)
}

export const SAMPLES: Samples = Object.freeze({
  [SampleName.Grid]: BENCH.grid,
  [SampleName.FewUuids]: randomUuids(BENCH.shortList),
  [SampleName.ManyUuids]: randomUuids(BENCH.longList),
  [SampleName.FewIds]: randomIds(BENCH.shortList),
  [SampleName.ManyIds]: randomIds(BENCH.longList),
})
