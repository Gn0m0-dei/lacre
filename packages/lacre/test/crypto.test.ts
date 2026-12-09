import { Buffer } from 'node:buffer'
import { createCipheriv, createHmac, hkdfSync, timingSafeEqual } from 'node:crypto'
import {
  assert,
  asyncProperty,
  constant,
  constantFrom,
  integer,
  nat,
  oneof,
  property,
  string,
  tuple,
  uint8Array,
} from 'fast-check'
import { describe, expect, expectTypeOf, it } from 'vite-plus/test'
import {
  constantTimeEqual,
  deriveSubkey,
  hmacTag,
  openBytes,
  randomNonce,
  sealBytes,
  subkeyInfo,
} from '#lacre/crypto.js'
import { TamperedError } from '#lacre/errors.js'
import { Mode } from '#lacre/lacre.model.js'
import { VectorSource } from './fixtures.model.js'
import type {
  BitFlip,
  ByteInput,
  ByteInputPair,
  GcmInput,
  GcmKnownAnswer,
  GcmOpening,
  GcmOpeningField,
  HkdfModeCase,
  PurposeCase,
  ReferenceFingerprint,
  SubkeyFingerprint,
} from './fixtures.model.js'
import { fromHex, toHex, toHexByte } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const {
  reference,
  purposeBoundaries,
  viewCases,
  headerLengths,
  subkeyProbe,
  subkeyUseCases,
  nonceDraws,
  maxPropertyDataBytes,
  maxPropertyAdditionalDataBytes,
  maxPropertyMarginBytes,
  maxPropertyExtraBytes,
  emptyDataWeight,
  nonEmptyDataWeight,
} = FIXTURES.crypto

const modes = Object.values(Mode)

const openingFields: readonly GcmOpeningField[] = ['key', 'nonce', 'sealed', 'additionalData']

const textEncoder = new TextEncoder()

const encodeText = (text: string) => textEncoder.encode(text)

const utf8Of = (text: string) => Buffer.from(text, reference.textEncoding)

const referenceInfo = (mode: Mode, purpose: string) =>
  Buffer.concat([
    utf8Of(reference.infoLabel),
    Buffer.of(reference.infoSeparator, reference.wireModes[mode]),
    utf8Of(purpose),
  ])

const referenceHkdf = (ikm: Uint8Array, info: Uint8Array) =>
  new Uint8Array(hkdfSync(reference.hash, ikm, new Uint8Array(), info, reference.subkeyLength))

const referenceTagHex = (key: Uint8Array, data: Uint8Array) =>
  toHex(createHmac(reference.hash, key).update(data).digest().subarray(0, reference.tagLength))

const referenceSealBytes = (
  key: Uint8Array,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  additionalData: Uint8Array,
) => {
  const cipher = createCipheriv(reference.cipher, key, nonce, {
    authTagLength: reference.tagLength,
  })
  cipher.setAAD(additionalData)
  return Uint8Array.from(
    Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]),
  )
}

const referenceSeal = ({ key, nonce, plaintext, additionalData }: GcmInput) =>
  referenceSealBytes(key.content, nonce.content, plaintext.content, additionalData.content)

const referenceKeyOf = (mode: Mode, key: Uint8Array) => {
  const { algorithm, usages } = reference.webCryptoKeys[mode]
  return crypto.subtle.importKey(reference.rawKeyFormat, Uint8Array.from(key), algorithm, false, [
    ...usages,
  ])
}

const hmacKeyOf = (key: Uint8Array) => referenceKeyOf(Mode.Sign, key)

const aesKeyOf = (key: Uint8Array) => referenceKeyOf(Mode.Seal, key)

const FINGERPRINTS: Readonly<Record<Mode, SubkeyFingerprint>> = {
  [Mode.Sign]: (subkey) => hmacTag(subkey, subkeyProbe.data),
  [Mode.Seal]: (subkey) => sealBytes(subkey, subkeyProbe.nonce, subkeyProbe.data, subkeyProbe.data),
}

const REFERENCE_FINGERPRINTS: Readonly<Record<Mode, ReferenceFingerprint>> = {
  [Mode.Sign]: (subkey) => referenceTagHex(subkey, subkeyProbe.data),
  [Mode.Seal]: (subkey) =>
    toHex(referenceSealBytes(subkey, subkeyProbe.nonce, subkeyProbe.data, subkeyProbe.data)),
}

const fingerprintOf = async (mode: Mode, pending: Promise<CryptoKey>) =>
  toHex(await FINGERPRINTS[mode](await pending))

const referenceFingerprintOf = (mode: Mode, subkey: Uint8Array) =>
  REFERENCE_FINGERPRINTS[mode](subkey.subarray(0, reference.subkeyLength))

const hkdfModeCases = FIXTURES.crypto.hkdfKnownAnswers.flatMap((knownAnswer) =>
  modes.map((mode) => {
    const modeCase: HkdfModeCase = { ...knownAnswer, mode }
    return modeCase
  }),
)

const referenceEqual = ({ left, right }: ByteInputPair) =>
  left.content.length === right.content.length && timingSafeEqual(left.content, right.content)

const flipBit = (bytes: Uint8Array, bit: number) => {
  const index = Math.floor(bit / reference.bitsPerByte)
  const mask = 1 << (bit % reference.bitsPerByte)
  return Uint8Array.from(bytes, (byte, position) => (position === index ? byte ^ mask : byte))
}

const lastBit = (bytes: Uint8Array) => bytes.length * reference.bitsPerByte - 1

const overwrite = (...inputs: readonly Uint8Array[]) => {
  inputs.forEach((input) => {
    input.set(input.map((byte) => ~byte))
  })
}

const knownOpening = ({ keyHex, nonceHex, sealedHex, additionalDataHex }: GcmKnownAnswer) => {
  const opening: GcmOpening = {
    key: fromHex(keyHex),
    nonce: fromHex(nonceHex),
    sealed: fromHex(sealedHex),
    additionalData: fromHex(additionalDataHex),
  }
  return opening
}

const sealKnownAnswer = async ({
  keyHex,
  nonceHex,
  plaintextHex,
  additionalDataHex,
}: GcmKnownAnswer) =>
  sealBytes(
    await aesKeyOf(fromHex(keyHex)),
    fromHex(nonceHex),
    fromHex(plaintextHex),
    fromHex(additionalDataHex),
  )

const openWith = async ({ key, nonce, sealed, additionalData }: GcmOpening) =>
  openBytes(await aesKeyOf(key), nonce, sealed, additionalData)

const withFlip = (opening: GcmOpening, { field, bit }: BitFlip) => {
  const altered: GcmOpening = { ...opening, [field]: flipBit(opening[field], bit) }
  return altered
}

const sealedOpening = (input: GcmInput) => {
  const opening: GcmOpening = {
    key: input.key.view,
    nonce: input.nonce.view,
    sealed: referenceSeal(input),
    additionalData: input.additionalData.view,
  }
  return opening
}

const anyMargin = uint8Array({ maxLength: maxPropertyMarginBytes })

const anyViewOf = (content: Uint8Array) =>
  oneof(
    constant(content),
    tuple(constantFrom(...viewCases), anyMargin, anyMargin).map(([{ allocate }, before, after]) =>
      allocate([...before, ...content, ...after]).subarray(
        before.length,
        before.length + content.length,
      ),
    ),
  ).map((view) => {
    const input: ByteInput = { content, view }
    return input
  })

const anyBytesInput = (minLength: number, maxLength: number) =>
  uint8Array({ minLength, maxLength, size: 'max' }).chain(anyViewOf)

const anyKey = anyBytesInput(reference.keyLength, reference.keyLength)

const anyNonce = anyBytesInput(reference.nonceLength, reference.nonceLength)

const anyData = oneof(
  { arbitrary: anyBytesInput(0, 0), weight: emptyDataWeight },
  { arbitrary: anyBytesInput(1, maxPropertyDataBytes), weight: nonEmptyDataWeight },
)

const anyAdditionalData = (minLength: number) =>
  oneof(
    constantFrom(...headerLengths).chain((length) => anyBytesInput(length, length)),
    anyBytesInput(minLength, maxPropertyAdditionalDataBytes),
  )

const fillToMaxPurpose = (text: string) =>
  text.concat(reference.purposeFiller.repeat(reference.maxPurposeBytes - utf8Of(text).length))

const anyPurposeText = string({
  unit: 'binary',
  minLength: reference.minPurposeBytes,
  maxLength: reference.maxPurposeCodePoints,
})

const anyPurpose = oneof(
  constantFrom(...purposeBoundaries),
  string({
    unit: 'binary-ascii',
    minLength: reference.minPurposeBytes,
    maxLength: reference.minPurposeBytes,
  }),
  anyPurposeText,
  anyPurposeText.map(fillToMaxPurpose),
)

const anyPurposeCase = tuple(constantFrom(...modes), anyPurpose).map(([mode, purpose]) => {
  const purposeCase: PurposeCase = { mode, purpose }
  return purposeCase
})

const anyInfo = oneof(
  anyPurposeCase.map(({ mode, purpose }) => referenceInfo(mode, purpose)),
  uint8Array({ maxLength: maxPropertyDataBytes, size: 'max' }),
).chain(anyViewOf)

const anyGcmInput = (minAdditionalDataLength: number) =>
  tuple(anyKey, anyNonce, anyData, anyAdditionalData(minAdditionalDataLength)).map(
    ([key, nonce, plaintext, additionalData]) => {
      const input: GcmInput = { key, nonce, plaintext, additionalData }
      return input
    },
  )

const anyBitFlip = (opening: GcmOpening) =>
  constantFrom(...openingFields).chain((field) =>
    nat({ max: lastBit(opening[field]) }).map((bit) => {
      const flip: BitFlip = { field, bit }
      return flip
    }),
  )

const anyTamperedOpening = anyGcmInput(1)
  .map(sealedOpening)
  .chain((opening) => anyBitFlip(opening).map((flip) => withFlip(opening, flip)))

const anyResizedSealed = (sealed: Uint8Array) =>
  oneof(
    integer({ min: 1, max: sealed.length }).map((cut) => sealed.subarray(0, sealed.length - cut)),
    uint8Array({ minLength: 1, maxLength: maxPropertyExtraBytes }).map((extra) =>
      Uint8Array.from([...sealed, ...extra]),
    ),
  )

const anyResizedOpening = anyGcmInput(0)
  .map(sealedOpening)
  .chain((opening) =>
    anyResizedSealed(opening.sealed).map((sealed) => {
      const resized: GcmOpening = { ...opening, sealed }
      return resized
    }),
  )

const anyContent = uint8Array({ maxLength: maxPropertyDataBytes })

const anyNonEmptyContent = uint8Array({ minLength: 1, maxLength: maxPropertyDataBytes })

const anyIndexOf = (bytes: Uint8Array) =>
  oneof(constant(0), constant(bytes.length - 1), nat({ max: bytes.length - 1 }))

const anyEqualContents = anyContent.chain((bytes) =>
  tuple(constant(bytes), constant(Uint8Array.from(bytes))),
)

const anyOneByteApart = anyNonEmptyContent
  .chain((bytes) =>
    tuple(constant(bytes), anyIndexOf(bytes), integer({ min: 1, max: reference.maxByte })),
  )
  .chain(([bytes, index, difference]) =>
    tuple(
      constant(bytes),
      constant(bytes.map((byte, position) => (position === index ? byte ^ difference : byte))),
    ),
  )

const anyWithPrefix = anyNonEmptyContent.chain((bytes) =>
  nat({ max: bytes.length - 1 }).chain((length) =>
    oneof(
      tuple(constant(bytes), constant(bytes.subarray(0, length))),
      tuple(constant(bytes.subarray(0, length)), constant(bytes)),
    ),
  ),
)

const anyBytePair = oneof(
  anyEqualContents,
  anyOneByteApart,
  anyWithPrefix,
  tuple(anyContent, anyContent),
)
  .chain(([left, right]) => tuple(anyViewOf(left), anyViewOf(right)))
  .map(([left, right]) => {
    const pair: ByteInputPair = { left, right }
    return pair
  })

describe('crypto', () => {
  it.each(hkdfModeCases)(
    `derives from IKM hex "$ikmHex", an empty salt and info hex "$infoHex" a $mode key that works as the first ${String(reference.subkeyLength)} bytes of the HKDF-SHA256 output ($source)`,
    async ({ ikmHex, infoHex, okmHex, mode }) => {
      expect(await fingerprintOf(mode, deriveSubkey(fromHex(ikmHex), mode, fromHex(infoHex)))).toBe(
        referenceFingerprintOf(mode, fromHex(okmHex)),
      )
    },
  )

  it.each(subkeyUseCases)(
    'derives the $mode subkey as a non-extractable key with the algorithm and the usages of the reference key only ($source)',
    async ({ mode }) => {
      const { algorithm, usages } = reference.webCryptoKeys[mode]
      const info = subkeyInfo(mode, encodeText(FIXTURES.purpose))
      const subkey = await deriveSubkey(FIXTURES.keys.masterKey1, mode, info)
      expect(subkey.extractable).toBe(false)
      expect(subkey.algorithm.name).toBe(algorithm.name)
      expect(subkey.usages.toSorted()).toEqual(usages)
      await expect(crypto.subtle.exportKey(reference.rawKeyFormat, subkey)).rejects.toThrow(
        DOMException,
      )
    },
  )

  it.each(FIXTURES.crypto.subkeyInfos)(
    `builds the $mode info for purpose "${FIXTURES.purpose}" as "${reference.infoLabel}", ${toHexByte(reference.infoSeparator)}, the wire mode and the purpose ($source)`,
    ({ mode, infoHex }) => {
      expect(toHex(subkeyInfo(mode, encodeText(FIXTURES.purpose)))).toBe(infoHex)
    },
  )

  it.each(FIXTURES.subkeys)(
    `derives a $mode key for purpose "${FIXTURES.purpose}" that works as the independently computed subkey ($source)`,
    async ({ mode, subkeyHex }) => {
      const info = subkeyInfo(mode, encodeText(FIXTURES.purpose))
      expect(await fingerprintOf(mode, deriveSubkey(FIXTURES.keys.masterKey1, mode, info))).toBe(
        referenceFingerprintOf(mode, fromHex(subkeyHex)),
      )
    },
  )

  it.each(FIXTURES.crypto.hmacKnownAnswers)(
    `tags $label with the first ${String(reference.tagLength)} bytes of HMAC-SHA256 ($source)`,
    async ({ keyHex, dataHex, tagHex }) => {
      expect(toHex(await hmacTag(await hmacKeyOf(fromHex(keyHex)), fromHex(dataHex)))).toBe(tagHex)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    'seals $label as ciphertext followed by its tag ($source)',
    async (knownAnswer) => {
      expect(toHex(await sealKnownAnswer(knownAnswer))).toBe(knownAnswer.sealedHex)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    'opens $label back to its plaintext ($source)',
    async (knownAnswer) => {
      expect(toHex(await openWith(knownOpening(knownAnswer)))).toBe(knownAnswer.plaintextHex)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    `rejects $label with the first ciphertext bit flipped with ${TamperedError.name} ($source)`,
    async (knownAnswer) => {
      const opening = knownOpening(knownAnswer)
      await expect(openWith({ ...opening, sealed: flipBit(opening.sealed, 0) })).rejects.toThrow(
        TamperedError,
      )
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    `rejects $label with the last tag bit flipped with ${TamperedError.name} ($source)`,
    async (knownAnswer) => {
      const opening = knownOpening(knownAnswer)
      const sealed = flipBit(opening.sealed, lastBit(opening.sealed))
      await expect(openWith({ ...opening, sealed })).rejects.toThrow(TamperedError)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    `rejects $label with one additional data bit flipped with ${TamperedError.name} ($source)`,
    async (knownAnswer) => {
      const opening = knownOpening(knownAnswer)
      const additionalData = flipBit(opening.additionalData, 0)
      await expect(openWith({ ...opening, additionalData })).rejects.toThrow(TamperedError)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    `reports $label with a flipped bit as a ${TamperedError.name} that carries no cause ($source)`,
    async (knownAnswer) => {
      const opening = knownOpening(knownAnswer)
      const sealed = flipBit(opening.sealed, 0)
      await expect(openWith({ ...opening, sealed })).rejects.not.toHaveProperty(FIXTURES.causeField)
    },
  )

  it.each(FIXTURES.subkeys)(
    'keeps the $mode subkey when the caller overwrites the master key and info before awaiting ($source)',
    async ({ mode, subkeyHex }) => {
      const masterKey = Uint8Array.from(FIXTURES.keys.masterKey1)
      const info = subkeyInfo(mode, encodeText(FIXTURES.purpose))
      const pending = deriveSubkey(masterKey, mode, info)
      overwrite(masterKey, info)
      expect(await fingerprintOf(mode, pending)).toBe(
        referenceFingerprintOf(mode, fromHex(subkeyHex)),
      )
    },
  )

  it.each(FIXTURES.crypto.hmacKnownAnswers)(
    'keeps the tag of $label when the caller overwrites the data before awaiting ($source)',
    async ({ keyHex, dataHex, tagHex }) => {
      const subkey = await hmacKeyOf(fromHex(keyHex))
      const data = fromHex(dataHex)
      const pending = hmacTag(subkey, data)
      overwrite(data)
      expect(toHex(await pending)).toBe(tagHex)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    'keeps the sealing of $label when the caller overwrites every byte input before awaiting ($source)',
    async ({ keyHex, nonceHex, plaintextHex, additionalDataHex, sealedHex }) => {
      const subkey = await aesKeyOf(fromHex(keyHex))
      const nonce = fromHex(nonceHex)
      const plaintext = fromHex(plaintextHex)
      const additionalData = fromHex(additionalDataHex)
      const pending = sealBytes(subkey, nonce, plaintext, additionalData)
      overwrite(nonce, plaintext, additionalData)
      expect(toHex(await pending)).toBe(sealedHex)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    'keeps the opening of $label when the caller overwrites every byte input before awaiting ($source)',
    async (knownAnswer) => {
      const { key, nonce, sealed, additionalData } = knownOpening(knownAnswer)
      const subkey = await aesKeyOf(key)
      const pending = openBytes(subkey, nonce, sealed, additionalData)
      overwrite(nonce, sealed, additionalData)
      expect(toHex(await pending)).toBe(knownAnswer.plaintextHex)
    },
  )

  it(`draws a nonce of ${String(reference.nonceLength)} bytes (${VectorSource.TokenEnvelopeSpec})`, () => {
    expect(randomNonce().length).toBe(reference.nonceLength)
  })

  it(`draws ${String(nonceDraws)} distinct nonces in as many calls (${VectorSource.TokenEnvelopeSpec})`, () => {
    expect(new Set(Array.from({ length: nonceDraws }, () => toHex(randomNonce()))).size).toBe(
      nonceDraws,
    )
  })

  it.each(FIXTURES.crypto.equalityCases)(
    'compares $label as $equal ($source)',
    ({ leftHex, rightHex, equal }) => {
      expect(constantTimeEqual(fromHex(leftHex), fromHex(rightHex))).toBe(equal)
    },
  )

  it('returns the subkey info as bytes backed by an ArrayBuffer', () => {
    expectTypeOf(subkeyInfo).returns.toEqualTypeOf<Uint8Array<ArrayBuffer>>()
  })

  it('resolves a derived subkey as a CryptoKey', () => {
    expectTypeOf(deriveSubkey).returns.resolves.toEqualTypeOf<CryptoKey>()
  })

  it('resolves an HMAC tag as bytes backed by an ArrayBuffer', () => {
    expectTypeOf(hmacTag).returns.resolves.toEqualTypeOf<Uint8Array<ArrayBuffer>>()
  })

  it('resolves sealed bytes as bytes backed by an ArrayBuffer', () => {
    expectTypeOf(sealBytes).returns.resolves.toEqualTypeOf<Uint8Array<ArrayBuffer>>()
  })

  it('resolves opened bytes as bytes backed by an ArrayBuffer', () => {
    expectTypeOf(openBytes).returns.resolves.toEqualTypeOf<Uint8Array<ArrayBuffer>>()
  })

  it('returns a nonce as bytes backed by an ArrayBuffer', () => {
    expectTypeOf(randomNonce).returns.toEqualTypeOf<Uint8Array<ArrayBuffer>>()
  })

  it('builds the info of any mode and any purpose of 1 to 255 UTF-8 bytes as a reference concatenation does (property)', () => {
    assert(
      property(anyPurposeCase, ({ mode, purpose }) => {
        expect(toHex(subkeyInfo(mode, encodeText(purpose)))).toBe(
          toHex(referenceInfo(mode, purpose)),
        )
      }),
    )
  })

  it('derives for every mode, every 32-byte master key and every info a key that works as the subkey node:crypto hkdfSync derives, views included (property)', async () => {
    await assert(
      asyncProperty(constantFrom(...modes), anyKey, anyInfo, async (mode, key, info) => {
        expect(await fingerprintOf(mode, deriveSubkey(key.view, mode, info.view))).toBe(
          referenceFingerprintOf(mode, referenceHkdf(key.content, info.content)),
        )
      }),
    )
  })

  it('tags any data, empty included, as node:crypto createHmac truncated to the tag length does, views included (property)', async () => {
    await assert(
      asyncProperty(anyKey, anyData, async (key, data) => {
        expect(toHex(await hmacTag(await hmacKeyOf(key.view), data.view))).toBe(
          referenceTagHex(key.content, data.content),
        )
      }),
    )
  })

  it('seals any plaintext, empty included, as node:crypto AES-256-GCM does with the same nonce and additional data, views included (property)', async () => {
    await assert(
      asyncProperty(anyGcmInput(0), async (input) => {
        const { key, nonce, plaintext, additionalData } = input
        expect(
          toHex(
            await sealBytes(
              await aesKeyOf(key.view),
              nonce.view,
              plaintext.view,
              additionalData.view,
            ),
          ),
        ).toBe(toHex(referenceSeal(input)))
      }),
    )
  })

  it('opens anything node:crypto AES-256-GCM sealed back to its plaintext, views included (property)', async () => {
    await assert(
      asyncProperty(anyGcmInput(0), async (input) => {
        expect(toHex(await openWith(sealedOpening(input)))).toBe(toHex(input.plaintext.content))
      }),
    )
  })

  it(`rejects any sealed bytes with one bit of the key, nonce, ciphertext, tag or additional data flipped with ${TamperedError.name} (property)`, async () => {
    await assert(
      asyncProperty(anyTamperedOpening, async (opening) => {
        await expect(openWith(opening)).rejects.toThrow(TamperedError)
      }),
    )
  })

  it(`rejects any truncated or extended sealed bytes with ${TamperedError.name} (property)`, async () => {
    await assert(
      asyncProperty(anyResizedOpening, async (opening) => {
        await expect(openWith(opening)).rejects.toThrow(TamperedError)
      }),
    )
  })

  it('compares any two byte arrays, views included, as node:crypto timingSafeEqual after a length check does (property)', () => {
    assert(
      property(anyBytePair, (pair) => {
        expect(constantTimeEqual(pair.left.view, pair.right.view)).toBe(referenceEqual(pair))
      }),
    )
  })
})
