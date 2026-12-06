import {
  array,
  assert,
  constant,
  constantFrom,
  integer,
  nat,
  oneof,
  property,
  tuple,
  uint8Array,
} from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { PaddingOverflowError, TamperedError } from '#lacre/errors.js'
import { normalizeBuckets, padPayload, unpadPayload } from '#lacre/padding.js'
import type { BucketSizes } from '#lacre/lacre.model.js'
import { AllowedBucketBoundary, InvalidBucketBoundary } from './fixtures.model.js'
import type { BucketSizesCheck, PaddingOutcome, PaddingPropertyCase } from './fixtures.model.js'
import { fromHex, toHex, toHexByte } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import { referenceBucketFor, referenceLargest } from './reference.utils.js'
import { sampledLabels } from './statistics.utils.js'

const {
  buckets,
  reference,
  invalidBucketSizes,
  largestBucketSize,
  firstSizeBeyondInt32,
  maxPropertyBuckets,
  maxPropertyBucketBytes,
  duplicateProneBucketMax,
  maxPropertyOverflowBytes,
  maxPropertyPaddedBytes,
  maxPropertyZeroBytes,
  statisticsSuffix,
  propertyRuns,
} = FIXTURES.padding

const invalidBucketBoundaries = Object.values(InvalidBucketBoundary)

const allowedBucketBoundaries = Object.values(AllowedBucketBoundary)

const sortedUniqueBuckets = (pad: BucketSizes) =>
  Array.from(new Set([pad].flat())).toSorted((left, right) => left - right)

const isStrictlyIncreasing = (sizes: readonly number[]) =>
  sizes.slice(1).every((size, index) => size > Math.max(...sizes.slice(0, index + 1)))

const referencePadHex = (payloadHex: string, payloadLength: number, size: number) =>
  `${payloadHex}${reference.markerHex}${reference.zeroHex.repeat(size - payloadLength - 1)}`

const referencePad = (payload: Uint8Array, size: number) =>
  fromHex(referencePadHex(toHex(payload), payload.length, size))

const acceptedOutcome = (payloadHex: string) => {
  const accepted: PaddingOutcome = { payloadHex }
  return accepted
}

const rejectedOutcome = () => {
  const rejected: PaddingOutcome = {}
  return rejected
}

const referenceUnpad = (padded: Uint8Array) => {
  const payloadHex = toHex(padded).match(reference.paddedHex)?.at(1)
  return payloadHex == null ? rejectedOutcome() : acceptedOutcome(payloadHex)
}

const unpadWithLacre = (padded: Uint8Array) => {
  try {
    return acceptedOutcome(toHex(unpadPayload(padded)))
  } catch (error) {
    if (error instanceof TamperedError) {
      return rejectedOutcome()
    }
    throw error
  }
}

const isRejectedOrCanonical = (padded: Uint8Array) => {
  const { payloadHex } = unpadWithLacre(padded)
  return (
    payloadHex == null ||
    referencePadHex(payloadHex, fromHex(payloadHex).length, padded.length) === toHex(padded)
  )
}

const anyBucketSize = oneof(
  integer({ min: 1, max: maxPropertyBucketBytes }),
  integer({ min: 1, max: duplicateProneBucketMax }),
  constantFrom(...buckets),
)

const anyBucketList = array(anyBucketSize, { minLength: 1, maxLength: maxPropertyBuckets })

const anyBucketSizes = oneof(anyBucketSize, anyBucketList)

const anyFittingLength = (sizes: readonly number[]) => {
  const largest = referenceLargest(sizes)
  const smaller = sizes.filter((size) => size < largest)
  const exactFit = constantFrom(...sizes).map((size) => size - 1)
  const anywhere = nat({ max: largest - 1 })
  const oneByteTooLarge = smaller.length ? [constantFrom(...smaller)] : []
  return oneof(exactFit, anywhere, ...oneByteTooLarge)
}

const toPropertyCase = (sizes: readonly number[], length: number) =>
  uint8Array({ minLength: length, maxLength: length }).map((payload) => {
    const propertyCase: PaddingPropertyCase = { buckets: sizes, payload }
    return propertyCase
  })

const anyFittingCase = anyBucketList
  .map(sortedUniqueBuckets)
  .chain((sizes) => anyFittingLength(sizes).chain((length) => toPropertyCase(sizes, length)))

const anyOverflowingCase = tuple(
  anyBucketList.map(sortedUniqueBuckets),
  nat({ max: maxPropertyOverflowBytes }),
).chain(([sizes, excess]) => toPropertyCase(sizes, referenceLargest(sizes) + excess))

const anyZeros = nat({ max: maxPropertyZeroBytes })

const anyNonMarkerByte = oneof(
  integer({ min: 1, max: reference.marker - 1 }),
  integer({ min: reference.marker + 1, max: reference.maxByte }),
)

const anyCanonicalPadded = tuple(uint8Array({ maxLength: maxPropertyPaddedBytes }), anyZeros).map(
  ([payload, zeros]) => referencePad(payload, payload.length + 1 + zeros),
)

const anyAllZeros = uint8Array({ max: 0, minLength: 1, maxLength: maxPropertyPaddedBytes })

const anyWrongLastByte = tuple(
  uint8Array({ maxLength: maxPropertyPaddedBytes }),
  anyNonMarkerByte,
  anyZeros,
).map(([payload, last, zeros]) => Uint8Array.from([...payload, last, ...new Uint8Array(zeros)]))

const anyPadded = oneof(
  uint8Array({ maxLength: maxPropertyPaddedBytes }),
  anyCanonicalPadded,
  anyAllZeros,
  anyWrongLastByte,
  constant(new Uint8Array()),
)

const anyInvalidBucketSize = oneof(
  constant(largestBucketSize + 1),
  constantFrom(...invalidBucketSizes),
  integer({ min: largestBucketSize + 1, max: Number.MAX_SAFE_INTEGER }),
)

const anyListWithInvalidSize = tuple(
  array(anyBucketSize, { maxLength: maxPropertyBuckets }),
  anyInvalidBucketSize,
  array(anyBucketSize, { maxLength: maxPropertyBuckets }),
).map(([before, invalid, after]) => [...before, invalid, ...after])

const anyInvalidBucketSizes = oneof(anyInvalidBucketSize, anyListWithInvalidSize)

const sizesAboveLargest = (pad: BucketSizes) =>
  [pad].flat().filter((size) => size > largestBucketSize)

const invalidBucketChecks: Readonly<Record<InvalidBucketBoundary, BucketSizesCheck>> = {
  [InvalidBucketBoundary.JustAboveLargest]: (pad) =>
    sizesAboveLargest(pad).includes(largestBucketSize + 1),
  [InvalidBucketBoundary.FarAboveLargest]: (pad) =>
    sizesAboveLargest(pad).some((size) => size > largestBucketSize + 1),
  [InvalidBucketBoundary.BeyondInt32]: (pad) =>
    sizesAboveLargest(pad).some(
      (size) => Number.isSafeInteger(size) && size >= firstSizeBeyondInt32,
    ),
  [InvalidBucketBoundary.AboveLargestAlone]: (pad) =>
    typeof pad === 'number' && Boolean(sizesAboveLargest(pad).length),
  [InvalidBucketBoundary.AboveLargestInList]: (pad) =>
    typeof pad !== 'number' && Boolean(sizesAboveLargest(pad).length),
}

const reachedInvalidBoundaries = (pad: BucketSizes) =>
  invalidBucketBoundaries.filter((boundary) => invalidBucketChecks[boundary](pad))

const sampledInvalidBoundaries = () =>
  sampledLabels(anyInvalidBucketSizes.map(reachedInvalidBoundaries), propertyRuns, statisticsSuffix)

const anyAllowedBucketSize = oneof(
  constant(largestBucketSize),
  integer({ min: 1, max: largestBucketSize }),
)

const anyAllowedBucketSizes = oneof(
  anyAllowedBucketSize,
  array(anyAllowedBucketSize, { minLength: 1, maxLength: maxPropertyBuckets }),
)

const allowedBucketChecks: Readonly<Record<AllowedBucketBoundary, BucketSizesCheck>> = {
  [AllowedBucketBoundary.LargestAlone]: (pad) => pad === largestBucketSize,
  [AllowedBucketBoundary.LargestInList]: (pad) =>
    typeof pad !== 'number' && pad.includes(largestBucketSize),
}

const reachedAllowedBoundaries = (pad: BucketSizes) =>
  allowedBucketBoundaries.filter((boundary) => allowedBucketChecks[boundary](pad))

const sampledAllowedBoundaries = () =>
  sampledLabels(anyAllowedBucketSizes.map(reachedAllowedBoundaries), propertyRuns, statisticsSuffix)

describe('padding', () => {
  it.each(FIXTURES.padding.bucketCases)(
    `pads $length bytes to $bucket with buckets ${JSON.stringify(buckets)} ($source)`,
    ({ length, bucket }) => {
      expect(padPayload(new Uint8Array(length), buckets).length).toBe(bucket)
    },
  )

  it.each(FIXTURES.padding.knownAnswers)(
    'pads hex "$payloadHex" to bucket size $bucket as hex "$paddedHex" ($source)',
    ({ payloadHex, bucket, paddedHex }) => {
      expect(toHex(padPayload(fromHex(payloadHex), [bucket]))).toBe(paddedHex)
    },
  )

  it.each(FIXTURES.padding.knownAnswers)(
    'unpads hex "$paddedHex" as hex "$payloadHex" ($source)',
    ({ payloadHex, paddedHex }) => {
      expect(toHex(unpadPayload(fromHex(paddedHex)))).toBe(payloadHex)
    },
  )

  it.each(FIXTURES.padding.overflowCases)(
    `throws PaddingOverflowError for $length bytes with buckets ${JSON.stringify(buckets)} ($source)`,
    ({ length }) => {
      expect(() => padPayload(new Uint8Array(length), buckets)).toThrow(PaddingOverflowError)
    },
  )

  it.each(FIXTURES.padding.invalidPaddings)(
    'rejects $label with a TamperedError ($source)',
    ({ hex }) => {
      expect(() => unpadPayload(fromHex(hex))).toThrow(TamperedError)
    },
  )

  it.each(FIXTURES.padding.normalizationCases)(
    'normalizes $label to $buckets ($source)',
    ({ pad, buckets: expected }) => {
      expect(normalizeBuckets(pad)).toEqual(expected)
    },
  )

  it.each(FIXTURES.padding.invalidBuckets)(
    'rejects $label with a RangeError ($source)',
    ({ pad }) => {
      expect(() => normalizeBuckets(pad)).toThrow(RangeError)
    },
  )

  it('normalizes any valid bucket sizes to a strictly increasing list (property)', () => {
    assert(
      property(anyBucketSizes, (pad) => {
        expect(isStrictlyIncreasing(normalizeBuckets(pad))).toBe(true)
      }),
    )
  })

  it('normalizes any valid bucket sizes to exactly the sizes it was given (property)', () => {
    assert(
      property(anyBucketSizes, (pad) => {
        expect(new Set(normalizeBuckets(pad))).toEqual(new Set([pad].flat()))
      }),
    )
  })

  it('rejects any invalid size, alone or in a bucket list, with a RangeError (property)', () => {
    assert(
      property(anyInvalidBucketSizes, (pad) => {
        expect(() => normalizeBuckets(pad)).toThrow(RangeError)
      }),
      { numRuns: propertyRuns },
    )
  })

  it.each(invalidBucketBoundaries)(
    'generates invalid bucket sizes that reach the boundary "%s" (statistics)',
    (boundary) => {
      expect(sampledInvalidBoundaries()).toContain(boundary)
    },
  )

  it('normalizes any allowed bucket sizes, up to the largest allowed size, to their sorted unique list (property)', () => {
    assert(
      property(anyAllowedBucketSizes, (pad) => {
        expect(normalizeBuckets(pad)).toEqual(sortedUniqueBuckets(pad))
      }),
      { numRuns: propertyRuns },
    )
  })

  it.each(allowedBucketBoundaries)(
    'generates allowed bucket sizes that reach the boundary "%s" (statistics)',
    (boundary) => {
      expect(sampledAllowedBoundaries()).toContain(boundary)
    },
  )

  it(`pads any fitting payload as a reference ISO/IEC 7816-4 padder does, ${toHexByte(reference.marker)} then zeros to the smallest bucket (property)`, () => {
    assert(
      property(anyFittingCase, ({ buckets: sizes, payload }) => {
        expect(toHex(padPayload(payload, sizes))).toBe(
          toHex(referencePad(payload, referenceBucketFor(payload.length, sizes))),
        )
      }),
    )
  })

  it('throws PaddingOverflowError for any payload that does not fit the largest bucket with its marker (property)', () => {
    assert(
      property(anyOverflowingCase, ({ buckets: sizes, payload }) => {
        expect(() => padPayload(payload, sizes)).toThrow(PaddingOverflowError)
      }),
    )
  })

  it('round-trips any fitting payload (property)', () => {
    assert(
      property(anyFittingCase, ({ buckets: sizes, payload }) => {
        expect(toHex(unpadPayload(padPayload(payload, sizes)))).toBe(toHex(payload))
      }),
    )
  })

  it('accepts and rejects any padded input as a reference ISO/IEC 7816-4 unpadder does (property)', () => {
    assert(
      property(anyPadded, (padded) => {
        expect(unpadWithLacre(padded)).toStrictEqual(referenceUnpad(padded))
      }),
    )
  })

  it('accepts a padded input only when it is the reference padding of what it returns (property)', () => {
    assert(
      property(anyPadded, (padded) => {
        expect(isRejectedOrCanonical(padded)).toBe(true)
      }),
    )
  })
})
