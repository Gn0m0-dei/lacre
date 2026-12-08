import { describe, expect, it } from 'vite-plus/test'
import { decodeToken, encodeToken } from '#lacre/envelope.js'
import {
  bytes,
  type Codec,
  type CodecRecord,
  type Decoded,
  type DecodeOptions,
  type EncodeOptions,
  idSet,
  keyring,
} from '#lacre/index.js'
import type { EncodeContext } from '#lacre/lacre.model.js'
import { buildVectorFile } from '#scripts/build-vectors.js'
import { readVectorFile, readVectorText, serializeVectorFile } from '#scripts/vectors.adapter.js'
import { type NegativeVector, type PositiveVector, VectorCodec } from '#scripts/vectors.model.js'
import { VectorSource } from './fixtures.model.js'
import type { AllowedVectorValues, DecodedVectorExpiry, VectorValues } from './fixtures.model.js'
import { fromHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const VECTOR_FILE = readVectorFile()

const { vectorCases } = FIXTURES

const { codecs, errors, zeroNonce, millisecondsPerSecond } = FIXTURES.vectors

const publishedKeys = Object.fromEntries(
  Object.entries(VECTOR_FILE.keys).map(([keyId, hex]) => [keyId, fromHex(hex)]),
)

const lowestPublishedKeyId = Math.min(...Object.keys(publishedKeys).map(Number))

const keysFor = (activeKeyId: number) => keyring({ active: activeKeyId, keys: publishedKeys })

const vectorNames = [...VECTOR_FILE.positive, ...VECTOR_FILE.negative].map(({ name }) => name)

const caseNames = [...vectorCases.positive, ...vectorCases.negative].map(({ name }) => name)

const encodeOptions = <Value>(vector: PositiveVector, codec: Codec<Value>) => {
  const options: EncodeOptions<Value> = {
    codec,
    mode: vector.mode,
    keys: keysFor(vector.activeKeyId),
    purpose: vector.purpose,
    ...(vector.expiresIn == null ? {} : { expiresIn: vector.expiresIn }),
    ...(vector.pad == null ? {} : { pad: vector.pad }),
  }
  return options
}

const encodeContext = (vector: PositiveVector) => {
  const context: EncodeContext = {
    drawNonce: () => (vector.nonce == null ? zeroNonce : fromHex(vector.nonce)),
    now: vector.now,
  }
  return context
}

const encodeVector = (vector: PositiveVector) =>
  vector.codec === VectorCodec.IdSet
    ? encodeToken(vector.input, encodeOptions(vector, idSet), encodeContext(vector))
    : encodeToken(fromHex(vector.input), encodeOptions(vector, bytes), encodeContext(vector))

const reopenOptions = <Values>(vector: PositiveVector, allowed: CodecRecord<Values>) => {
  const options: DecodeOptions<Values> = {
    codecs: allowed,
    mode: vector.mode,
    keys: keysFor(lowestPublishedKeyId),
    purpose: vector.purpose,
  }
  return options
}

const decodeVector = (vector: PositiveVector) =>
  vector.codec === VectorCodec.IdSet
    ? decodeToken(vector.token, reopenOptions(vector, codecs[VectorCodec.IdSet]), vector.now)
    : decodeToken(vector.token, reopenOptions(vector, codecs[VectorCodec.Bytes]), vector.now)

const inputOf = (vector: PositiveVector) =>
  vector.codec === VectorCodec.IdSet ? vector.input : fromHex(vector.input)

const expiryOf = (vector: PositiveVector) => {
  const expiry: DecodedVectorExpiry =
    vector.expiresIn == null
      ? {}
      : { expiresAt: new Date((vector.now + vector.expiresIn) * millisecondsPerSecond) }
  return expiry
}

const entryOf = (vector: PositiveVector) => {
  const entry: Decoded<VectorValues> =
    vector.codec === VectorCodec.IdSet
      ? { codec: vector.codec, value: vector.input, keyId: vector.activeKeyId, ...expiryOf(vector) }
      : {
          codec: vector.codec,
          value: fromHex(vector.input),
          keyId: vector.activeKeyId,
          ...expiryOf(vector),
        }
  return entry
}

const noAllowedCodecs: CodecRecord<AllowedVectorValues> = {}

const allowedCodecs = (names: readonly VectorCodec[]) =>
  names
    .map((name) => codecs[name])
    .reduce<CodecRecord<AllowedVectorValues>>(
      (allowed, codec) => ({ ...allowed, ...codec }),
      noAllowedCodecs,
    )

const rejectOptions = (vector: NegativeVector) => {
  const options: DecodeOptions<AllowedVectorValues> = {
    codecs: allowedCodecs(vector.codecs),
    mode: vector.mode,
    keys: keysFor(lowestPublishedKeyId),
    purpose: vector.purpose,
    ...(vector.clockTolerance == null ? {} : { clockTolerance: vector.clockTolerance }),
  }
  return options
}

describe(`the v1 test vectors (${VectorSource.V1Vectors})`, () => {
  it('hold exactly the cases the generator issues them from, in order', () => {
    expect(vectorNames).toEqual(caseNames)
  })

  it('are, byte for byte, the file the generator writes from those cases today', async () => {
    expect(serializeVectorFile(await buildVectorFile())).toBe(readVectorText())
  })

  it.each(VECTOR_FILE.positive)('reproduce the token of $name', async (vector) => {
    expect(await encodeVector(vector)).toBe(vector.token)
  })

  it.each(VECTOR_FILE.positive)(
    'decode $name back to its input, with its own codec allowed',
    async (vector) => {
      expect((await decodeVector(vector)).value).toEqual(inputOf(vector))
    },
  )

  it.each(VECTOR_FILE.positive)(
    `decode $name under its codec name, its active key id and the expiry its lifetime sets (${VectorSource.TokenEnvelopeSpec})`,
    async (vector) => {
      expect(await decodeVector(vector)).toStrictEqual(entryOf(vector))
    },
  )

  it.each(VECTOR_FILE.negative)(
    'reject $name with $error, with every published key and the listed codecs',
    async (vector) => {
      await expect(decodeToken(vector.token, rejectOptions(vector), vector.now)).rejects.toThrow(
        errors[vector.error],
      )
    },
  )
})
