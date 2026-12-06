import { PaddingOverflowError, TamperedError } from './errors.js'
import { LACRE } from './lacre.config.js'
import type { BucketSizes } from './lacre.model.js'

const isValidBucket = (bucket: number) =>
  Number.isSafeInteger(bucket) && bucket > 0 && bucket <= LACRE.padding.maxBucketSize

export const normalizeBuckets = (pad: BucketSizes) => {
  const buckets = typeof pad === 'number' ? [pad] : [...pad]
  const hasValidBuckets = Boolean(buckets.length) && buckets.every(isValidBucket)
  if (!hasValidBuckets) {
    throw new RangeError(
      `lacre: pad must be one or more whole byte sizes from 1 to ${String(LACRE.padding.maxBucketSize)}`,
    )
  }
  return [...new Set(buckets)].toSorted((left, right) => left - right)
}

export const padPayload = (payload: Uint8Array, buckets: readonly number[]) => {
  const size = buckets.find((bucket) => bucket >= payload.length + LACRE.padding.markerLength)
  if (size == null) {
    throw new PaddingOverflowError()
  }
  const padded = new Uint8Array(size)
  padded.set(payload)
  padded.set([LACRE.padding.marker], payload.length)
  return padded
}

export const unpadPayload = (padded: Uint8Array) => {
  const markerIndex = padded.findLastIndex((byte) => Boolean(byte))
  const hasMarker = markerIndex >= 0 && padded.at(markerIndex) === LACRE.padding.marker
  if (!hasMarker) {
    throw new TamperedError()
  }
  return padded.subarray(0, markerIndex)
}
