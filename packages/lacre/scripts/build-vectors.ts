import { toBase64Url } from '#lacre/base64url.js'
import { encodeToken } from '#lacre/envelope.js'
import { bytes, type Codec, type EncodeOptions, idSet, keyring, Mode } from '#lacre/index.js'
import { VectorTokenOriginKind } from '#test/fixtures.model.js'
import type {
  NegativeVectorCase,
  PositiveVectorCase,
  VectorTokenOrigin,
} from '#test/fixtures.model.js'
import { fromHex, toHex } from '#test/hex.utils.js'
import { FIXTURES } from '#test/lacre.fixtures.js'
import { referenceToken } from '#test/reference.utils.js'
import { VECTORS } from './vectors.config.js'
import {
  type NegativeVector,
  type PositiveVector,
  VectorCodec,
  type VectorFile,
  type VectorInput,
} from './vectors.model.js'

const { vectorCases, context, vectorNonce } = FIXTURES

const issuingKeys = () =>
  Object.fromEntries(
    [...vectorCases.publishedKeys, ...vectorCases.unpublishedKeys].map(({ keyId, key }) => [
      keyId,
      key,
    ]),
  )

const publishedKeys = () =>
  Object.fromEntries(vectorCases.publishedKeys.map(({ keyId, key }) => [String(keyId), toHex(key)]))

const encodeOptions = <Value>(vectorCase: PositiveVectorCase, codec: Codec<Value>) => {
  const options: EncodeOptions<Value> = {
    codec,
    mode: vectorCase.mode,
    keys: keyring({ active: vectorCase.activeKeyId, keys: issuingKeys() }),
    purpose: vectorCase.purpose,
    ...(vectorCase.expiresIn == null ? {} : { expiresIn: vectorCase.expiresIn }),
    ...(vectorCase.pad == null ? {} : { pad: vectorCase.pad }),
  }
  return options
}

const issueToken = (vectorCase: PositiveVectorCase) =>
  vectorCase.codec === VectorCodec.IdSet
    ? encodeToken(vectorCase.input, encodeOptions(vectorCase, idSet), context)
    : encodeToken(fromHex(vectorCase.input), encodeOptions(vectorCase, bytes), context)

const vectorInput = (vectorCase: PositiveVectorCase) => {
  const input: VectorInput =
    vectorCase.codec === VectorCodec.IdSet
      ? { codec: VectorCodec.IdSet, input: vectorCase.input }
      : { codec: VectorCodec.Bytes, input: vectorCase.input }
  return input
}

const positiveVector = async (vectorCase: PositiveVectorCase) => {
  const isSealed = vectorCase.mode === Mode.Seal
  const vector: PositiveVector = {
    name: vectorCase.name,
    mode: vectorCase.mode,
    purpose: vectorCase.purpose,
    activeKeyId: vectorCase.activeKeyId,
    ...vectorInput(vectorCase),
    ...(vectorCase.expiresIn == null ? {} : { expiresIn: vectorCase.expiresIn }),
    ...(vectorCase.pad == null ? {} : { pad: vectorCase.pad }),
    now: context.now,
    ...(isSealed ? { nonce: toHex(vectorNonce) } : {}),
    token: await issueToken(vectorCase),
  }
  return vector
}

const originToken = async (origin: VectorTokenOrigin) => {
  switch (origin.kind) {
    case VectorTokenOriginKind.Altered:
      return origin.alter(await issueToken(origin.from))
    case VectorTokenOriginKind.Bytes:
      return toBase64Url(fromHex(origin.hex))
    case VectorTokenOriginKind.Reference:
      return referenceToken(origin.input)
    default: {
      const unhandled: never = origin
      return unhandled
    }
  }
}

const negativeVector = async (vectorCase: NegativeVectorCase) => {
  const { now = context.now } = vectorCase
  const vector: NegativeVector = {
    name: vectorCase.name,
    mode: vectorCase.mode,
    purpose: vectorCase.purpose,
    codecs: vectorCase.codecs,
    ...(vectorCase.clockTolerance == null ? {} : { clockTolerance: vectorCase.clockTolerance }),
    error: vectorCase.error,
    now,
    token: await originToken(vectorCase.origin),
  }
  return vector
}

export const buildVectorFile = async () => {
  const file: VectorFile = {
    version: VECTORS.version,
    keys: publishedKeys(),
    positive: await Promise.all(vectorCases.positive.map(positiveVector)),
    negative: await Promise.all(vectorCases.negative.map(negativeVector)),
  }
  return file
}
