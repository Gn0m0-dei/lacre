import { BENCH } from './bench.config.js'
import type { Dataset } from './bench.model.js'

const { mulberry32 } = BENCH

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

export const sampleIds = ({ count, catalog }: Dataset) => {
  const random = randomGenerator(BENCH.seed)
  const ids = new Set<number>()
  while (ids.size < count) {
    ids.add(Math.floor(random() * catalog))
  }
  return [...ids].toSorted((left, right) => left - right)
}
