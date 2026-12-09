import {
  array,
  assert,
  asyncProperty,
  constantFrom,
  double,
  integer,
  nat,
  oneof,
  string,
  tuple,
  uint8Array,
} from 'fast-check'
import { describe, expect, expectTypeOf, it, vi } from 'vite-plus/test'
import { bytes } from '#lacre/codecs/bytes.js'
import { idSet } from '#lacre/codecs/id-set.js'
import { decode, encode, encodeToken } from '#lacre/envelope.js'
import { TamperedError, UnknownCodecError } from '#lacre/errors.js'
import { decode as publicDecode, encode as publicEncode } from '#lacre/index.js'
import { keyring } from '#lacre/keyring.js'
import type { Codec, EncodeOptions, KeyLookup, Keyring } from '#lacre/lacre.model.js'
import { Mode } from '#lacre/lacre.model.js'
import { PurposeBoundary, VectorSource } from './fixtures.model.js'
import type {
  ByteViewCase,
  CodeUnitCheck,
  DecodeInputs,
  EncodeInputs,
  MutableDecodeOptions,
  MutableEncodeOptions,
  MutableFavoriteCodecs,
  MutableKeyring,
  PurposeBoundaryCheck,
  ReferenceTokenInput,
} from './fixtures.model.js'
import { fromHex, toHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import { foreignBytes } from './realm.adapter.js'
import { referenceToken, utf8Of } from './reference.utils.js'
import { sampledLabels } from './statistics.utils.js'
import { tokenBytes } from './tokens.utils.js'

const {
  nonceDrawCases,
  ids,
  unsortedIds,
  payloadHex,
  otherPurpose,
  maxPurpose,
  surrogatePairPurpose,
  favorites,
  favoritesDecoding,
  favoritesEntry,
  knownTokens,
  validCodecIdBoundaries,
  invalidCodecIds,
  outputMargin,
  foreignPayloadScript,
  reference,
  maxPropertyPayloadBytes,
  maxPropertyCodecId,
  maxPropertyPurposeCodePoints,
  maxPropertyPurposeFill,
  statisticsSuffix,
  propertyRuns,
} = FIXTURES.envelope

const purposeBoundaries = Object.values(PurposeBoundary)

const { context, vectorNonce } = FIXTURES

const { masterKey1 } = FIXTURES.keys

const cryptoReference = FIXTURES.crypto.reference

const headerReference = FIXTURES.format.reference

const modes = Object.values(Mode)

const sealKnownTokens = knownTokens.filter((known) => known.mode === Mode.Seal)

const sealedBodyOffset = headerReference.baseHeaderLength + headerReference.nonceLengths[Mode.Seal]

const referenceIsCodecId = (codecId: number) =>
  (codecId & headerReference.maxByte) === codecId && codecId !== reference.reservedCodecId

const referenceAcceptsPurpose = (purposeText: string) => {
  const utf8 = utf8Of(purposeText)
  const isWellFormed = utf8.toString(cryptoReference.textEncoding) === purposeText
  const { length } = utf8
  return (
    isWellFormed &&
    length >= cryptoReference.minPurposeBytes &&
    length <= cryptoReference.maxPurposeBytes
  )
}

const knownTokenInput = (mode: Mode) => {
  const input: ReferenceTokenInput = {
    mode,
    keyId: favoritesEntry.keyId,
    codecId: FIXTURES.idSet.codecId.id,
    masterKey: masterKey1,
    purpose: FIXTURES.purpose,
    payload: fromHex(payloadHex),
    nonce: vectorNonce,
    padded: false,
  }
  return input
}

const codecWithId = (id: number) => {
  const codec: Codec<Uint8Array> = { ...bytes, id }
  return codec
}

const returning = (payload: Uint8Array) => {
  const codec: Codec<readonly number[]> = { ...idSet, encode: () => payload }
  return codec
}

const keyringResolvingAnyId = (activeKeyId: number) => {
  const lookup: KeyLookup = { key: masterKey1 }
  const keys: Keyring = { activeKeyId, resolve: () => Promise.resolve(lookup) }
  return keys
}

const keyringOf = ({ keyId, masterKey }: ReferenceTokenInput) =>
  keyring({ active: keyId, keys: { [keyId]: masterKey } })

const encodeInput = (input: ReferenceTokenInput) =>
  encodeToken(
    input.payload,
    {
      codec: codecWithId(input.codecId),
      mode: input.mode,
      keys: keyringOf(input),
      purpose: input.purpose,
    },
    { ...context, drawNonce: () => input.nonce },
  )

const roundTripHex = async (input: ReferenceTokenInput) => {
  const keys = keyringOf(input)
  const codec = codecWithId(input.codecId)
  const { mode } = input
  const token = await encode(input.payload, { codec, mode, keys, purpose: input.purpose })
  const result = await decode(token, { codecs: { raw: codec }, mode, keys, purpose: input.purpose })
  return toHex(result.value)
}

const encodeFavorites = (mode: Mode, purposeText = FIXTURES.purpose) =>
  encode(ids, { ...favorites, mode, purpose: purposeText })

const decodeFavorites = (token: string, mode: Mode, purposeText = FIXTURES.purpose) =>
  decode(token, { ...favoritesDecoding, mode, purpose: purposeText })

const encodesWith = async (options: EncodeOptions<Uint8Array>) => {
  try {
    await encodeToken(fromHex(payloadHex), options, context)
    return true
  } catch (error) {
    if (error instanceof RangeError) {
      return false
    }
    throw error
  }
}

const embedInLargerBuffer = ({ allocate }: ByteViewCase, content: Uint8Array) =>
  allocate([...outputMargin, ...content, ...outputMargin]).subarray(
    outputMargin.length,
    outputMargin.length + content.length,
  )

const arrangeEncoding = (mode: Mode) => {
  const keys: MutableKeyring = { ...FIXTURES.keyring.standard }
  const options: MutableEncodeOptions = { ...favorites, mode, keys }
  const inputs: EncodeInputs = { ids: [...ids], keys, options }
  return inputs
}

const arrangeDecoding = (mode: Mode) => {
  const codecs: MutableFavoriteCodecs = { ...favoritesDecoding.codecs }
  const options: MutableDecodeOptions = { ...favoritesDecoding, mode, codecs }
  const inputs: DecodeInputs = { codecs, options }
  return inputs
}

const anyMode = constantFrom(...modes)

const anyKeyId = oneof(
  constantFrom(...FIXTURES.format.keyIdBoundaries),
  nat({ max: headerReference.maxByte }),
)

const anyValidCodecId = oneof(
  constantFrom(...validCodecIdBoundaries),
  integer({ min: 1, max: headerReference.maxByte }),
)

const anyMasterKey = uint8Array({
  minLength: cryptoReference.keyLength,
  maxLength: cryptoReference.keyLength,
})

const anyValidPurpose = oneof(
  constantFrom(...FIXTURES.crypto.purposeBoundaries),
  string({
    unit: 'binary',
    minLength: cryptoReference.minPurposeBytes,
    maxLength: cryptoReference.maxPurposeCodePoints,
  }),
)

const anyPayload = oneof(
  { arbitrary: uint8Array({ maxLength: 0 }), weight: FIXTURES.crypto.emptyDataWeight },
  {
    arbitrary: uint8Array({ minLength: 1, maxLength: maxPropertyPayloadBytes, size: 'max' }),
    weight: FIXTURES.crypto.nonEmptyDataWeight,
  },
)

const anyNonce = uint8Array({
  minLength: cryptoReference.nonceLength,
  maxLength: cryptoReference.nonceLength,
})

const anyTokenInput = tuple(
  anyMode,
  anyKeyId,
  anyValidCodecId,
  anyMasterKey,
  anyValidPurpose,
  anyPayload,
  anyNonce,
).map(([mode, keyId, codecId, masterKey, purposeText, payload, nonce]) => {
  const input: ReferenceTokenInput = {
    mode,
    keyId,
    codecId,
    masterKey,
    purpose: purposeText,
    payload,
    nonce,
    padded: false,
  }
  return input
})

const anyCodecId = oneof(
  constantFrom(...validCodecIdBoundaries, ...invalidCodecIds),
  integer({ min: -maxPropertyCodecId, max: maxPropertyCodecId }),
  double(),
)

const anyCodeUnitBetween = (first: number, last: number) =>
  integer({ min: first, max: last }).map((codeUnit) => String.fromCharCode(codeUnit))

const anyCodePointOrSurrogate = oneof(
  string({ unit: 'binary', minLength: 1, maxLength: 1 }),
  anyCodeUnitBetween(reference.firstSurrogate, reference.lastSurrogate),
)

const anyCodePointsOrSurrogates = array(anyCodePointOrSurrogate, {
  maxLength: maxPropertyPurposeCodePoints,
})

const anyGeneratedSurrogatePair = tuple(
  anyCodePointsOrSurrogates,
  anyCodeUnitBetween(reference.firstSurrogate, reference.firstLowSurrogate - 1),
  anyCodeUnitBetween(reference.firstLowSurrogate, reference.lastSurrogate),
  anyCodePointsOrSurrogates,
).map(([before, highUnit, lowUnit, after]) => [...before, highUnit, lowUnit, ...after])

const asSingleUnit = (text: string) => [text]

const fillerPurposeUnits = (length: number) =>
  asSingleUnit(cryptoReference.purposeFiller.repeat(length))

const anyPurposeUnits = oneof(
  constantFrom(
    ...FIXTURES.crypto.purposeBoundaries,
    ...FIXTURES.envelope.invalidPurposes.map((rejection) => rejection.purpose),
  ).map(asSingleUnit),
  string({ unit: 'binary', maxLength: maxPropertyPurposeCodePoints }).map(asSingleUnit),
  anyCodePointsOrSurrogates,
  anyGeneratedSurrogatePair,
  nat({ max: maxPropertyPurposeFill }).map(fillerPurposeUnits),
  integer({ min: cryptoReference.maxPurposeBytes + 1, max: maxPropertyPurposeFill }).map(
    fillerPurposeUnits,
  ),
)

const joinUnits = (units: readonly string[]) => units.join('')

const anyPurpose = anyPurposeUnits.map(joinUnits)

const isHighSurrogate: CodeUnitCheck = (codeUnit) =>
  codeUnit >= reference.firstSurrogate && codeUnit < reference.firstLowSurrogate

const isLowSurrogate: CodeUnitCheck = (codeUnit) =>
  codeUnit >= reference.firstLowSurrogate && codeUnit <= reference.lastSurrogate

const codeUnitIndexes = (text: string) =>
  Array.from({ length: text.length }, (_unit, index) => index)

const isGeneratedSurrogate = (unit: string, isInRange: CodeUnitCheck) =>
  unit.length === 1 && isInRange(unit.charCodeAt(0))

const purposeChecks: Readonly<Record<PurposeBoundary, PurposeBoundaryCheck>> = {
  [PurposeBoundary.LoneHighSurrogate]: (units) => {
    const text = joinUnits(units)
    return codeUnitIndexes(text).some(
      (index) =>
        isHighSurrogate(text.charCodeAt(index)) && !isLowSurrogate(text.charCodeAt(index + 1)),
    )
  },
  [PurposeBoundary.LoneLowSurrogate]: (units) => {
    const text = joinUnits(units)
    return codeUnitIndexes(text).some(
      (index) =>
        isLowSurrogate(text.charCodeAt(index)) && !isHighSurrogate(text.charCodeAt(index - 1)),
    )
  },
  [PurposeBoundary.GeneratedSurrogatePair]: (units) =>
    units.some(
      (unit, index) =>
        isGeneratedSurrogate(unit, isHighSurrogate) &&
        isGeneratedSurrogate(joinUnits(units.slice(index + 1, index + 2)), isLowSurrogate),
    ),
  [PurposeBoundary.LongerThanAllowed]: (units) =>
    utf8Of(joinUnits(units)).length > cryptoReference.maxPurposeBytes,
}

const reachedPurposeBoundaries = (units: readonly string[]) =>
  purposeBoundaries.filter((boundary) => purposeChecks[boundary](units))

const sampledPurposeBoundaries = () =>
  sampledLabels(anyPurposeUnits.map(reachedPurposeBoundaries), propertyRuns, statisticsSuffix)

describe('envelope', () => {
  it.each(nonceDrawCases)(
    'draws nonces of $drawnLengths bytes from the platform for one $mode token ($source)',
    async ({ mode, drawnLengths }) => {
      const getRandomValues = vi.spyOn(crypto, 'getRandomValues')
      try {
        await encode(ids, { ...favorites, mode })
        expect(getRandomValues.mock.calls.map(([array]) => array.byteLength)).toEqual(drawnLengths)
      } finally {
        getRandomValues.mockRestore()
      }
    },
  )

  describe.each(knownTokens)('a $mode token', ({ source, mode, token }) => {
    it(`matches the token node:crypto builds with HKDF-SHA256 and HMAC-SHA256 truncated to ${String(cryptoReference.tagLength)} bytes or AES-256-GCM over the header (${source})`, () => {
      expect(referenceToken(knownTokenInput(mode))).toBe(token)
    })

    it(`is what encode issues for the ids under the test key, nonce and purpose (${source})`, async () => {
      expect(await encodeToken(ids, { ...favorites, mode }, context)).toBe(token)
    })

    it.each(FIXTURES.crypto.viewCases)(
      `is what encode issues when the codec returns its payload as a $label inside a larger buffer (${source})`,
      async (viewCase) => {
        const payload = embedInLargerBuffer(viewCase, fromHex(payloadHex))
        expect(
          await encodeToken(ids, { ...favorites, mode, codec: returning(payload) }, context),
        ).toBe(token)
      },
    )

    it(`is what encode issues when the codec returns its payload as a ${Uint8Array.name} of another realm (${source})`, async () => {
      const payload = foreignBytes(foreignPayloadScript)
      expect(
        await encodeToken(ids, { ...favorites, mode, codec: returning(payload) }, context),
      ).toBe(token)
    })

    it.each(FIXTURES.envelope.encodeInputChanges)(
      `is what encode issues when the caller changes $label right after the call (${source})`,
      async ({ change }) => {
        const inputs = arrangeEncoding(mode)
        const pending = encodeToken(inputs.ids, inputs.options, context)
        change(inputs)
        expect(await pending).toBe(token)
      },
    )

    it(`is what encode issues when the caller overwrites the codec output right after the call (${source})`, async () => {
      const payload = fromHex(payloadHex)
      const pending = encodeToken(ids, { ...favorites, mode, codec: returning(payload) }, context)
      payload.reverse()
      expect(await pending).toBe(token)
    })

    it(`decodes to the ids, the codec name and the key id (${source})`, async () => {
      expect(await decodeFavorites(token, mode)).toEqual(favoritesEntry)
    })

    it.each(FIXTURES.envelope.decodeInputChanges)(
      `decodes as issued when the caller changes $label right after the call (${source})`,
      async ({ change }) => {
        const inputs = arrangeDecoding(mode)
        const pending = decode(token, inputs.options)
        change(inputs)
        expect(await pending).toEqual(favoritesEntry)
      },
    )

    it(`is rejected for purpose "${otherPurpose}" instead of "${FIXTURES.purpose}" with ${TamperedError.name} (${VectorSource.TokenEnvelopeSpec})`, async () => {
      await expect(decodeFavorites(token, mode, otherPurpose)).rejects.toThrow(TamperedError)
    })

    it(`is rejected with ${UnknownCodecError.name} when its codec is not allowed (${VectorSource.PayloadCodecsSpec})`, async () => {
      await expect(
        decode(token, { ...favoritesDecoding, mode, codecs: { raw: bytes } }),
      ).rejects.toThrow(UnknownCodecError)
    })

    it.each(FIXTURES.envelope.invalidPurposes)(
      `is not decoded for $label: a ${RangeError.name} ($source)`,
      async (rejection) => {
        await expect(decodeFavorites(token, mode, rejection.purpose)).rejects.toThrow(RangeError)
      },
    )

    it.each(FIXTURES.envelope.invalidPurposes)(
      `is not issued for $label: a ${RangeError.name} ($source)`,
      async (rejection) => {
        await expect(encodeFavorites(mode, rejection.purpose)).rejects.toThrow(RangeError)
      },
    )

    it(`round-trips an unsorted id set with a duplicate to its sorted unique ids (${VectorSource.PayloadCodecsSpec})`, async () => {
      const issued = await encode(unsortedIds, { ...favorites, mode })
      expect(await decodeFavorites(issued, mode)).toEqual(favoritesEntry)
    })

    it(`round-trips under a purpose of exactly ${String(cryptoReference.maxPurposeBytes)} UTF-8 bytes in two-byte characters (${VectorSource.V1CorePlan})`, async () => {
      const issued = await encodeFavorites(mode, maxPurpose)
      expect(await decodeFavorites(issued, mode, maxPurpose)).toEqual(favoritesEntry)
    })

    it(`round-trips under a purpose with a surrogate pair, which is well-formed Unicode (${VectorSource.Ecma262WellFormedUnicode})`, async () => {
      const issued = await encodeFavorites(mode, surrogatePairPurpose)
      expect(await decodeFavorites(issued, mode, surrogatePairPurpose)).toEqual(favoritesEntry)
    })

    it(`keeps the purpose bytes out of the token (${VectorSource.TokenEnvelopeSpec})`, async () => {
      expect(toHex(tokenBytes(await encodeFavorites(mode)))).not.toContain(
        toHex(utf8Of(FIXTURES.purpose)),
      )
    })
  })

  it.each(sealKnownTokens)(
    'issues the $mode known token when the caller overwrites the nonce right after the call ($source)',
    async ({ mode, token }) => {
      const nonce = Uint8Array.from(vectorNonce)
      const pending = encodeToken(
        ids,
        { ...favorites, mode },
        { ...context, drawNonce: () => nonce },
      )
      nonce.reverse()
      expect(await pending).toBe(token)
    },
  )

  it.each(FIXTURES.envelope.overheads)(
    'adds $overhead bytes to the payload in $mode mode ($source)',
    async ({ mode, overhead }) => {
      expect(tokenBytes(await encodeFavorites(mode)).length).toBe(
        fromHex(payloadHex).length + overhead,
      )
    },
  )

  it(`seals the same ids into two different tokens (${VectorSource.TokenEnvelopeSpec})`, async () => {
    expect(await encodeFavorites(Mode.Seal)).not.toBe(await encodeFavorites(Mode.Seal))
  })

  it(`keeps the payload bytes out of a sealed token (${VectorSource.TokenEnvelopeSpec})`, async () => {
    const body = tokenBytes(await encodeFavorites(Mode.Seal)).subarray(sealedBodyOffset)
    expect(toHex(body)).not.toContain(payloadHex)
  })

  it.each(FIXTURES.envelope.modeMismatches)(
    `rejects a $issued token decoded as $expected with ${TamperedError.name} ($source)`,
    async ({ issued, expected }) => {
      const token = await encodeFavorites(issued)
      await expect(decodeFavorites(token, expected)).rejects.toThrow(TamperedError)
    },
  )

  it.each(invalidCodecIds)(
    `rejects codec id %s on encode with a ${RangeError.name} (${VectorSource.V1CorePlan})`,
    async (codecId) => {
      await expect(
        encode(fromHex(payloadHex), { ...favorites, codec: codecWithId(codecId) }),
      ).rejects.toThrow(RangeError)
    },
  )

  it.each(FIXTURES.keyring.invalidActiveKeyIds)(
    `rejects a custom keyring whose active key id is %s with a ${RangeError.name} (${VectorSource.KeyManagementSpec})`,
    async (activeKeyId) => {
      await expect(
        encode(ids, { ...favorites, keys: keyringResolvingAnyId(activeKeyId) }),
      ).rejects.toThrow(RangeError)
    },
  )

  it.each(FIXTURES.envelope.nonByteOutputs)(
    `rejects a codec output that is $label with a ${TypeError.name} (${VectorSource.PayloadCodecsSpec})`,
    async ({ disguise }) => {
      const output = disguise(fromHex(payloadHex))
      await expect(encode(ids, { ...favorites, codec: returning(output) })).rejects.toThrow(
        TypeError,
      )
    },
  )

  it('narrows the value type by codec name', async () => {
    const token = await encodeFavorites(Mode.Sign)
    const result = await decode(token, {
      ...favoritesDecoding,
      codecs: { favorites: idSet, raw: bytes },
    })
    if (result.codec === 'favorites') {
      expectTypeOf(result.value).toEqualTypeOf<readonly number[]>()
    }
    if (result.codec === 'raw') {
      expectTypeOf(result.value).toEqualTypeOf<Uint8Array>()
    }
    expect(result.codec).toBe(favoritesEntry.codec)
  })

  it('exports encode from the package entry', () => {
    expect(publicEncode).toBe(encode)
  })

  it('exports decode from the package entry', () => {
    expect(publicDecode).toBe(decode)
  })

  it('encodes any payload as node:crypto does, for any mode, key id, codec id, master key, purpose and nonce (property)', async () => {
    await assert(
      asyncProperty(anyTokenInput, async (input) => {
        expect(await encodeInput(input)).toBe(referenceToken(input))
      }),
    )
  })

  it('decodes any payload it encodes back to the same bytes, for any mode, key id, codec id, master key and purpose (property)', async () => {
    await assert(
      asyncProperty(anyTokenInput, async (input) => {
        expect(await roundTripHex(input)).toBe(toHex(input.payload))
      }),
    )
  })

  it('accepts a codec id on encode exactly when it is a non-zero byte, as a byte mask check does (property)', async () => {
    await assert(
      asyncProperty(anyCodecId, async (codecId) => {
        expect(await encodesWith({ ...favorites, codec: codecWithId(codecId) })).toBe(
          referenceIsCodecId(codecId),
        )
      }),
    )
  })

  it(`accepts a purpose on encode exactly when it is well-formed Unicode and holds ${String(cryptoReference.minPurposeBytes)} to ${String(cryptoReference.maxPurposeBytes)} UTF-8 bytes, as a Buffer round trip shows (property)`, async () => {
    await assert(
      asyncProperty(anyPurpose, async (purposeText) => {
        expect(await encodesWith({ ...favorites, codec: bytes, purpose: purposeText })).toBe(
          referenceAcceptsPurpose(purposeText),
        )
      }),
      { numRuns: propertyRuns },
    )
  })

  it.each(purposeBoundaries)(
    'generates purposes that reach the boundary "%s" (statistics)',
    (boundary) => {
      expect(sampledPurposeBoundaries()).toContain(boundary)
    },
  )
})
