import {
  array,
  assert,
  asyncProperty,
  constant,
  constantFrom,
  integer,
  nat,
  oneof,
  statistics,
  tuple,
  uint8Array,
} from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { idSet } from '#lacre/codecs/id-set.js'
import { decode, decodeToken, encode, encodeToken } from '#lacre/envelope.js'
import { PaddingOverflowError, TamperedError, UnknownCodecError } from '#lacre/errors.js'
import { type BucketSizes, Mode } from '#lacre/lacre.model.js'
import { PaddingBoundary, VectorSource } from './fixtures.model.js'
import type {
  LifetimeOption,
  MutableEncodeOptions,
  PaddedEncodeInputs,
  PaddedTokenOutcome,
  PaddingBoundaryCheck,
  PaddingEnvelopeCase,
  PaddingOutcome,
  ReferenceTokenInput,
} from './fixtures.model.js'
import { fromHex, toHex, toHexByte } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import {
  referenceBucketFor,
  referenceFirstByte,
  referenceLargest,
  referenceToken,
} from './reference.utils.js'
import { tokenBytes } from './tokens.utils.js'

const { context } = FIXTURES

const { masterKey1 } = FIXTURES.keys

const { ids, favorites } = FIXTURES.envelope

const { keylessKeyring, shortestLifetime } = FIXTURES.expiry

const { emptyDataWeight, nonEmptyDataWeight } = FIXTURES.crypto

const { maxPropertyBuckets, maxPropertyBucketBytes, maxPropertyOverflowBytes } = FIXTURES.padding

const {
  files,
  filesDecoding,
  sealedFavorites,
  shortIds,
  longIds,
  favoriteBuckets,
  paddedFavorites,
  unsortedBuckets,
  statisticsSuffix,
  propertyRuns,
} = FIXTURES.paddingEnvelope

const headerReference = FIXTURES.format.reference

const paddingReference = FIXTURES.padding.reference

const modes = Object.values(Mode)

const boundaries = Object.values(PaddingBoundary)

const noLifetime: LifetimeOption = {}

const referenceExpiryLength = ({ expiresIn }: LifetimeOption) =>
  expiresIn == null ? 0 : headerReference.expiryLength

const referenceExpiryWeight = ({ expiresIn }: LifetimeOption) =>
  expiresIn == null ? 0 : headerReference.expiresWeight

const referenceTokenLength = (mode: Mode, bucket: number, lifetime: LifetimeOption) =>
  headerReference.baseHeaderLength +
  referenceExpiryLength(lifetime) +
  headerReference.nonceLengths[mode] +
  bucket +
  headerReference.tagLength

const referencePaddedFirstByte = ({ mode, lifetime }: PaddingEnvelopeCase) =>
  referenceFirstByte(mode, true) + referenceExpiryWeight(lifetime)

const paddedFavoritesToken = (mode: Mode) => {
  const input: ReferenceTokenInput = {
    mode,
    keyId: favorites.keys.activeKeyId,
    codecId: FIXTURES.idSet.codecId.id,
    masterKey: masterKey1,
    purpose: FIXTURES.purpose,
    payload: fromHex(paddedFavorites.hex),
    nonce: context.nonce,
    padded: true,
  }
  return referenceToken(input)
}

const paddedFilesToken = (mode: Mode, paddedHex: string) => {
  const input: ReferenceTokenInput = {
    mode,
    keyId: files.keys.activeKeyId,
    codecId: FIXTURES.bytes.codecId.id,
    masterKey: masterKey1,
    purpose: files.purpose,
    payload: fromHex(paddedHex),
    nonce: context.nonce,
    padded: true,
  }
  return referenceToken(input)
}

const arrangePaddedEncoding = (mode: Mode) => {
  const buckets = [...favoriteBuckets]
  const options: MutableEncodeOptions = { ...favorites, mode, pad: buckets }
  const inputs: PaddedEncodeInputs = { buckets, options }
  return inputs
}

const bucketSizesOf = (pad: BucketSizes) => [pad].flat()

const issuedToken = (tokenLength: number, firstByteHex: string) => {
  const outcome: PaddedTokenOutcome = { tokenLength, firstByteHex }
  return outcome
}

const decodedPayload = (payloadHex: string) => {
  const outcome: PaddingOutcome = { payloadHex }
  return outcome
}

const overflowedToken: PaddedTokenOutcome = {}

const overflowedPayload: PaddingOutcome = {}

const unlessOverflowed = async <Outcome>(attempt: Promise<Outcome>, overflowed: Outcome) => {
  try {
    return await attempt
  } catch (error) {
    if (error instanceof PaddingOverflowError) {
      return overflowed
    }
    throw error
  }
}

const issueCase = ({ mode, pad, lifetime, payload }: PaddingEnvelopeCase) =>
  encodeToken(payload, { ...files, mode, pad, ...lifetime }, context)

const issue = async (paddingCase: PaddingEnvelopeCase) => {
  const bytes = tokenBytes(await issueCase(paddingCase))
  return issuedToken(bytes.length, toHex(bytes).slice(0, headerReference.byteHexWidth))
}

const roundTrip = async (paddingCase: PaddingEnvelopeCase) => {
  const token = await issueCase(paddingCase)
  const { value } = await decodeToken(
    token,
    { ...filesDecoding, mode: paddingCase.mode },
    context.now,
  )
  return decodedPayload(toHex(value))
}

const issueWithLacre = (paddingCase: PaddingEnvelopeCase) =>
  unlessOverflowed(issue(paddingCase), overflowedToken)

const roundTripWithLacre = (paddingCase: PaddingEnvelopeCase) =>
  unlessOverflowed(roundTrip(paddingCase), overflowedPayload)

const referenceBucket = ({ pad, payload }: PaddingEnvelopeCase) =>
  referenceBucketFor(payload.length, bucketSizesOf(pad))

const referenceFits = (paddingCase: PaddingEnvelopeCase) =>
  Number.isFinite(referenceBucket(paddingCase))

const referenceIssue = (paddingCase: PaddingEnvelopeCase) =>
  referenceFits(paddingCase)
    ? issuedToken(
        referenceTokenLength(paddingCase.mode, referenceBucket(paddingCase), paddingCase.lifetime),
        toHex(Uint8Array.of(referencePaddedFirstByte(paddingCase))),
      )
    : overflowedToken

const referenceRoundTrip = (paddingCase: PaddingEnvelopeCase) =>
  referenceFits(paddingCase) ? decodedPayload(toHex(paddingCase.payload)) : overflowedPayload

const anyMode = constantFrom(...modes)

const anyBucketSize = integer({ min: 1, max: maxPropertyBucketBytes })

const anyPad = oneof(
  anyBucketSize,
  array(anyBucketSize, { minLength: 1, maxLength: maxPropertyBuckets }),
)

const anyLifetime = oneof(
  constant(noLifetime),
  integer({ min: shortestLifetime, max: headerReference.maxExpiry - context.now }).map(
    (expiresIn) => {
      const lifetime: LifetimeOption = { expiresIn }
      return lifetime
    },
  ),
)

const anyPayloadLength = (pad: BucketSizes) => {
  const sizes = bucketSizesOf(pad)
  const largest = referenceLargest(sizes)
  const smaller = sizes.filter((size) => size < largest)
  const nextBucket = smaller.length ? [constantFrom(...smaller)] : []
  return oneof(
    constantFrom(...sizes).map((size) => size - paddingReference.markerLength),
    constant(largest),
    ...nextBucket,
    nat({ max: largest + maxPropertyOverflowBytes }),
  )
}

const anyPayload = (pad: BucketSizes) =>
  oneof(
    { arbitrary: constant(new Uint8Array()), weight: emptyDataWeight },
    {
      arbitrary: anyPayloadLength(pad).chain((length) =>
        uint8Array({ minLength: length, maxLength: length }),
      ),
      weight: nonEmptyDataWeight,
    },
  )

const anyPaddingCase = tuple(anyMode, anyPad, anyLifetime).chain(([mode, pad, lifetime]) =>
  anyPayload(pad).map((payload) => {
    const paddingCase: PaddingEnvelopeCase = { mode, pad, lifetime, payload }
    return paddingCase
  }),
)

const boundaryChecks: Readonly<Record<PaddingBoundary, PaddingBoundaryCheck>> = {
  [PaddingBoundary.FillsBucket]: ({ pad, payload }) =>
    bucketSizesOf(pad).includes(payload.length + paddingReference.markerLength),
  [PaddingBoundary.NextBucket]: ({ pad, payload }) =>
    bucketSizesOf(pad).includes(payload.length) &&
    payload.length < referenceLargest(bucketSizesOf(pad)),
  [PaddingBoundary.OverflowsLargest]: ({ pad, payload }) =>
    payload.length === referenceLargest(bucketSizesOf(pad)),
  [PaddingBoundary.EmptyPayload]: ({ payload }) => !payload.length,
  [PaddingBoundary.WithExpiry]: ({ lifetime }) => lifetime.expiresIn != null,
  [PaddingBoundary.WithoutExpiry]: ({ lifetime }) => lifetime.expiresIn == null,
}

const reachedBoundaries = (paddingCase: PaddingEnvelopeCase) =>
  boundaries.filter((boundary) => boundaryChecks[boundary](paddingCase))

const statisticsCategory = (line: string) => line.replace(statisticsSuffix, '')

const sampledBoundaries = () => {
  const lines: string[] = []
  statistics(anyPaddingCase, reachedBoundaries, {
    numRuns: propertyRuns,
    logger: (line) => {
      lines.push(line)
    },
  })
  return lines.map(statisticsCategory)
}

describe('padding in the envelope', () => {
  describe.each(modes)('a padded %s token', (mode) => {
    it(`is the token node:crypto builds over the payload padded by hand, with the padded flag set (${paddedFavorites.source})`, async () => {
      expect(await encodeToken(ids, { ...favorites, mode, pad: favoriteBuckets }, context)).toBe(
        paddedFavoritesToken(mode),
      )
    })

    it.each(FIXTURES.paddingEnvelope.encodeInputChanges)(
      `is what encode issues when the caller changes $label right after the call (${paddedFavorites.source})`,
      async ({ change }) => {
        const inputs = arrangePaddedEncoding(mode)
        const pending = encodeToken(ids, inputs.options, context)
        change(inputs)
        expect(await pending).toBe(paddedFavoritesToken(mode))
      },
    )

    it(`starts with byte ${toHexByte(referenceFirstByte(mode, true))}, the version, mode and padded flag weights (${VectorSource.HeaderBitsByHand})`, async () => {
      const [firstByte] = tokenBytes(await encode(new Uint8Array(), { ...files, mode }))
      expect(firstByte).toBe(referenceFirstByte(mode, true))
    })

    it.each(FIXTURES.padding.bucketCases)(
      `holds $length payload bytes in a $bucket-byte bucket with buckets ${JSON.stringify(unsortedBuckets)}, after header and overhead ($source)`,
      async ({ length, bucket }) => {
        const token = await encode(new Uint8Array(length), { ...files, mode, pad: unsortedBuckets })
        expect(tokenBytes(token).length).toBe(referenceTokenLength(mode, bucket, noLifetime))
      },
    )

    it.each(FIXTURES.paddingEnvelope.paddedRoundTrips)(
      'round-trips hex "$payloadHex" padded ($source)',
      async ({ payloadHex }) => {
        const token = await encode(fromHex(payloadHex), { ...files, mode })
        expect(toHex((await decode(token, { ...filesDecoding, mode })).value)).toBe(payloadHex)
      },
    )

    it.each(FIXTURES.padding.knownAnswers)(
      'decodes to hex "$payloadHex" when its authenticated padding is hex "$paddedHex" ($source)',
      async ({ paddedHex, payloadHex }) => {
        const { value } = await decode(paddedFilesToken(mode, paddedHex), {
          ...filesDecoding,
          mode,
        })
        expect(toHex(value)).toBe(payloadHex)
      },
    )

    it.each(FIXTURES.padding.invalidPaddings)(
      `is rejected with ${TamperedError.name} when its authenticated padding is $label ($source)`,
      async ({ hex }) => {
        await expect(
          decode(paddedFilesToken(mode, hex), { ...filesDecoding, mode }),
        ).rejects.toThrow(TamperedError)
      },
    )

    it.each(FIXTURES.padding.invalidPaddings)(
      `is rejected with ${UnknownCodecError.name}, not ${TamperedError.name}, when its codec is not allowed and its padding is $label (${VectorSource.TokenEnvelopeSpec})`,
      async ({ hex }) => {
        await expect(
          decode(paddedFilesToken(mode, hex), {
            ...filesDecoding,
            mode,
            codecs: { favorites: idSet },
          }),
        ).rejects.toThrow(UnknownCodecError)
      },
    )

    it.each(FIXTURES.padding.overflowCases)(
      `is not issued for $length payload bytes with buckets ${JSON.stringify(unsortedBuckets)}: ${PaddingOverflowError.name} before it resolves the key ($source)`,
      async ({ length }) => {
        await expect(
          encode(new Uint8Array(length), {
            ...files,
            mode,
            pad: unsortedBuckets,
            keys: keylessKeyring,
          }),
        ).rejects.toThrow(PaddingOverflowError)
      },
    )

    it.each(FIXTURES.padding.invalidBuckets)(
      `is not issued for $label as pad: a ${RangeError.name} before it resolves the key ($source)`,
      async ({ pad }) => {
        await expect(
          encode(new Uint8Array(), { ...files, mode, pad, keys: keylessKeyring }),
        ).rejects.toThrow(RangeError)
      },
    )
  })

  it(`seals two different id sets into tokens of the same length with a bucket of ${JSON.stringify(sealedFavorites.pad)} (${VectorSource.TokenEnvelopeSpec})`, async () => {
    const short = tokenBytes(await encode(shortIds, sealedFavorites))
    const long = tokenBytes(await encode(longIds, sealedFavorites))
    expect(short.length).toBe(long.length)
  })

  it(`issues any padded token, with or without expiry, with the padded flag in byte 0 and a length of header, overhead and the smallest bucket larger than the payload, or ${PaddingOverflowError.name} exactly when no bucket is larger, in both modes (property)`, async () => {
    await assert(
      asyncProperty(anyPaddingCase, async (paddingCase) => {
        expect(await issueWithLacre(paddingCase)).toStrictEqual(referenceIssue(paddingCase))
      }),
      { numRuns: propertyRuns },
    )
  })

  it(`decodes any padded token it issues, with or without expiry, back to its payload, or issues none with ${PaddingOverflowError.name} exactly when no bucket is larger, in both modes (property)`, async () => {
    await assert(
      asyncProperty(anyPaddingCase, async (paddingCase) => {
        expect(await roundTripWithLacre(paddingCase)).toStrictEqual(referenceRoundTrip(paddingCase))
      }),
      { numRuns: propertyRuns },
    )
  })

  it.each(boundaries)(
    'generates property cases that reach the boundary "%s" (statistics)',
    (boundary) => {
      expect(sampledBoundaries()).toContain(boundary)
    },
  )
})
