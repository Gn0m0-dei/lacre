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
  PurposeCase,
} from './fixtures.model.js'
import { fromHex, toHex, toHexByte } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const {
  reference,
  purposeBoundaries,
  viewCases,
  headerLengths,
  invalidAesKeyLength,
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

const errorCauseKey: keyof Error = 'cause'

const textEncoder = new TextEncoder()

const encodeText = (text: string) => textEncoder.encode(text)

const utf8Of = (text: string) => Buffer.from(text, reference.textEncoding)

const referenceInfo = (mode: Mode, purpose: string) =>
  Buffer.concat([
    utf8Of(reference.infoLabel),
    Buffer.of(reference.infoSeparator, reference.wireModes[mode]),
    utf8Of(purpose),
  ])

const referenceHkdfHex = (ikm: Uint8Array, info: Uint8Array) =>
  toHex(
    new Uint8Array(hkdfSync(reference.hash, ikm, new Uint8Array(), info, reference.subkeyLength)),
  )

const referenceTagHex = (key: Uint8Array, data: Uint8Array) =>
  toHex(createHmac(reference.hash, key).update(data).digest().subarray(0, reference.tagLength))

const referenceSeal = ({ key, nonce, plaintext, additionalData }: GcmInput) => {
  const cipher = createCipheriv(reference.cipher, key.content, nonce.content, {
    authTagLength: reference.tagLength,
  })
  cipher.setAAD(additionalData.content)
  return Uint8Array.from(
    Buffer.concat([cipher.update(plaintext.content), cipher.final(), cipher.getAuthTag()]),
  )
}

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

const sealKnownAnswer = ({ keyHex, nonceHex, plaintextHex, additionalDataHex }: GcmKnownAnswer) =>
  sealBytes(fromHex(keyHex), fromHex(nonceHex), fromHex(plaintextHex), fromHex(additionalDataHex))

const openWith = ({ key, nonce, sealed, additionalData }: GcmOpening) =>
  openBytes(key, nonce, sealed, additionalData)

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
  it.each(FIXTURES.crypto.hkdfKnownAnswers)(
    'derives the HKDF-SHA256 output of IKM hex "$ikmHex", an empty salt and info hex "$infoHex" ($source)',
    async ({ ikmHex, infoHex, okmHex }) => {
      expect(toHex(await deriveSubkey(fromHex(ikmHex), fromHex(infoHex)))).toBe(okmHex)
    },
  )

  it.each(FIXTURES.crypto.subkeyInfos)(
    `builds the $mode info for purpose "${FIXTURES.purpose}" as "${reference.infoLabel}", ${toHexByte(reference.infoSeparator)}, the wire mode and the purpose ($source)`,
    ({ mode, infoHex }) => {
      expect(toHex(subkeyInfo(mode, encodeText(FIXTURES.purpose)))).toBe(infoHex)
    },
  )

  it.each(FIXTURES.subkeys)(
    `derives the independently computed $mode subkey for purpose "${FIXTURES.purpose}" ($source)`,
    async ({ mode, subkeyHex }) => {
      const info = subkeyInfo(mode, encodeText(FIXTURES.purpose))
      expect(toHex(await deriveSubkey(FIXTURES.keys.masterKey1, info))).toBe(subkeyHex)
    },
  )

  it.each(FIXTURES.crypto.hmacKnownAnswers)(
    `tags $label with the first ${String(reference.tagLength)} bytes of HMAC-SHA256 ($source)`,
    async ({ keyHex, dataHex, tagHex }) => {
      expect(toHex(await hmacTag(fromHex(keyHex), fromHex(dataHex)))).toBe(tagHex)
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
      await expect(openWith({ ...opening, sealed })).rejects.not.toHaveProperty(errorCauseKey)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    `lets the key import failure of a ${String(invalidAesKeyLength)}-byte key for $label through as Web Crypto's own DOMException (${VectorSource.WebCryptoSpec})`,
    async (knownAnswer) => {
      const opening = knownOpening(knownAnswer)
      const key = opening.key.subarray(0, invalidAesKeyLength)
      await expect(openWith({ ...opening, key })).rejects.toThrow(DOMException)
    },
  )

  it.each(FIXTURES.subkeys)(
    'keeps the $mode subkey when the caller overwrites the master key and info before awaiting ($source)',
    async ({ mode, subkeyHex }) => {
      const masterKey = Uint8Array.from(FIXTURES.keys.masterKey1)
      const info = subkeyInfo(mode, encodeText(FIXTURES.purpose))
      const pending = deriveSubkey(masterKey, info)
      overwrite(masterKey, info)
      expect(toHex(await pending)).toBe(subkeyHex)
    },
  )

  it.each(FIXTURES.crypto.hmacKnownAnswers)(
    'keeps the tag of $label when the caller overwrites the key and data before awaiting ($source)',
    async ({ keyHex, dataHex, tagHex }) => {
      const key = fromHex(keyHex)
      const data = fromHex(dataHex)
      const pending = hmacTag(key, data)
      overwrite(key, data)
      expect(toHex(await pending)).toBe(tagHex)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    'keeps the sealing of $label when the caller overwrites every input before awaiting ($source)',
    async ({ keyHex, nonceHex, plaintextHex, additionalDataHex, sealedHex }) => {
      const key = fromHex(keyHex)
      const nonce = fromHex(nonceHex)
      const plaintext = fromHex(plaintextHex)
      const additionalData = fromHex(additionalDataHex)
      const pending = sealBytes(key, nonce, plaintext, additionalData)
      overwrite(key, nonce, plaintext, additionalData)
      expect(toHex(await pending)).toBe(sealedHex)
    },
  )

  it.each(FIXTURES.crypto.gcmKnownAnswers)(
    'keeps the opening of $label when the caller overwrites every input before awaiting ($source)',
    async (knownAnswer) => {
      const { key, nonce, sealed, additionalData } = knownOpening(knownAnswer)
      const pending = openBytes(key, nonce, sealed, additionalData)
      overwrite(key, nonce, sealed, additionalData)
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

  it('resolves a derived subkey as bytes backed by an ArrayBuffer', () => {
    expectTypeOf(deriveSubkey).returns.resolves.toEqualTypeOf<Uint8Array<ArrayBuffer>>()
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

  it('derives the subkey node:crypto hkdfSync derives for any 32-byte master key and any info, views included (property)', async () => {
    await assert(
      asyncProperty(anyKey, anyInfo, async (key, info) => {
        expect(toHex(await deriveSubkey(key.view, info.view))).toBe(
          referenceHkdfHex(key.content, info.content),
        )
      }),
    )
  })

  it('tags any data, empty included, as node:crypto createHmac truncated to the tag length does, views included (property)', async () => {
    await assert(
      asyncProperty(anyKey, anyData, async (key, data) => {
        expect(toHex(await hmacTag(key.view, data.view))).toBe(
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
          toHex(await sealBytes(key.view, nonce.view, plaintext.view, additionalData.view)),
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
