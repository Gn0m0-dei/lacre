import { fromBase64Url, toBase64Url } from './base64url.js'
import { concatBytes } from './concat-bytes.js'
import {
  constantTimeEqual,
  deriveSubkey,
  hmacTag,
  openBytes,
  randomNonce,
  sealBytes,
  subkeyInfo,
} from './crypto.js'
import { ExpiredError, TamperedError, UnknownCodecError } from './errors.js'
import { packHeader, parseHeader } from './format.js'
import { assertKeyId, resolveMasterKey } from './keyring.js'
import { LACRE } from './lacre.config.js'
import {
  type AllowedCodecEntry,
  type AllowedCodecMap,
  type Codec,
  type CodecName,
  type CodecRecord,
  type Decoded,
  type DecodedMap,
  type DecodeOptions,
  type EncodeContext,
  type EncodeOptions,
  type HeaderExpiry,
  Mode,
  type ParsedHeader,
  type Protection,
} from './lacre.model.js'
import { ownBytes } from './own-bytes.js'
import { normalizeBuckets, padPayload, unpadPayload } from './padding.js'

const textEncoder = new TextEncoder()

const assertMode = (mode: Mode) => {
  if (!Object.values(Mode).includes(mode)) {
    throw new TypeError('lacre: mode must be sign or seal')
  }
}

const encodePurpose = (purpose: string) => {
  const encoded = textEncoder.encode(purpose)
  const isValidPurpose =
    !LACRE.envelope.loneSurrogate.test(purpose) &&
    encoded.length >= LACRE.format.minPurposeBytes &&
    encoded.length <= LACRE.format.maxPurposeBytes
  if (!isValidPurpose) {
    throw new RangeError('lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes')
  }
  return encoded
}

const assertCodecId = (codecId: number) => {
  const isValidCodecId =
    Number.isInteger(codecId) &&
    codecId >= LACRE.format.minCodecId &&
    codecId <= LACRE.format.maxCodecId
  if (!isValidCodecId) {
    throw new RangeError('lacre: codec ids must be integers from 1 to 255')
  }
}

const lifetimeError = () =>
  new RangeError('lacre: expiresIn must be a positive whole number of seconds within 32-bit time')

const expiryFrom = (now: number, expiresIn: number) => {
  const isValidLifetime = Number.isSafeInteger(expiresIn) && expiresIn > 0
  if (!isValidLifetime) {
    throw lifetimeError()
  }
  const expiresAt = now + expiresIn
  const isValidExpiry =
    Number.isSafeInteger(expiresAt) && expiresAt >= 0 && expiresAt <= LACRE.format.maxExpiry
  if (!isValidExpiry) {
    throw lifetimeError()
  }
  return expiresAt
}

const assertClockTolerance = (clockTolerance: number) => {
  const isValidTolerance = Number.isSafeInteger(clockTolerance) && clockTolerance >= 0
  if (!isValidTolerance) {
    throw new RangeError('lacre: clockTolerance must be a non-negative whole number of seconds')
  }
}

const assertNotExpired = (expiresAt: number, now: number, clockTolerance: number) => {
  if (now > expiresAt + clockTolerance) {
    throw new ExpiredError()
  }
}

const ownPayload = (payload: Uint8Array) => {
  const isBytes = ArrayBuffer.isView(payload) && payload[Symbol.toStringTag] === Uint8Array.name
  if (!isBytes) {
    throw new TypeError('lacre: a codec must encode its value to a Uint8Array')
  }
  return ownBytes(payload)
}

const signProtection: Protection = {
  nonceOf: () => new Uint8Array(LACRE.modes[Mode.Sign].nonceLength),
  protect: async (subkey, header, body) =>
    concatBytes(body, await hmacTag(subkey, concatBytes(header, body))),
  open: async (subkey, header, rest) => {
    const body = rest.subarray(0, rest.length - LACRE.format.tagLength)
    const expected = await hmacTag(subkey, concatBytes(header, body))
    const isAuthentic = constantTimeEqual(
      rest.subarray(rest.length - LACRE.format.tagLength),
      expected,
    )
    if (!isAuthentic) {
      throw new TamperedError()
    }
    return body
  },
}

const sealProtection: Protection = {
  nonceOf: (drawNonce) => ownBytes(drawNonce()),
  protect: async (subkey, header, body, nonce) =>
    concatBytes(nonce, await sealBytes(subkey, nonce, body, header)),
  open: (subkey, header, rest) => {
    const { nonceLength } = LACRE.modes[Mode.Seal]
    return openBytes(subkey, rest.subarray(0, nonceLength), rest.subarray(nonceLength), header)
  },
}

const PROTECTIONS: Readonly<Record<Mode, Protection>> = Object.freeze({
  [Mode.Sign]: signProtection,
  [Mode.Seal]: sealProtection,
})

const allowedCodecOf = <Values, Name extends keyof Values>(
  codecs: CodecRecord<Values>,
  name: Name,
) => {
  const allowed: AllowedCodecMap<Values>[Name] = { name, codec: codecs[name] }
  return allowed
}

const ownCodecNames = <Values>(codecs: CodecRecord<Values>) => {
  const names: CodecName<Values>[] = []
  for (const name in codecs) {
    if (Object.hasOwn(codecs, name)) {
      names.push(name)
    }
  }
  return names
}

const allowedCodecsById = <Values>(codecs: CodecRecord<Values>) => {
  if (Object.getOwnPropertySymbols(codecs).length) {
    throw new TypeError('lacre: codec names must be strings or numbers')
  }
  const names = ownCodecNames(codecs)
  const allowedById = new Map<number, AllowedCodecEntry<Values>>(
    names.map((name) => {
      const allowed = allowedCodecOf(codecs, name)
      return [allowed.codec.id, allowed]
    }),
  )
  if (allowedById.size !== names.length) {
    throw new TypeError('lacre: two allowed codecs share the same id')
  }
  return allowedById
}

const findAllowedCodec = <Values>(
  allowedById: ReadonlyMap<number, AllowedCodecEntry<Values>>,
  codecId: number,
) => {
  const allowed = allowedById.get(codecId)
  if (allowed == null) {
    throw new UnknownCodecError()
  }
  return allowed
}

const runCodec = <Value>(codec: Codec<Value>, payload: Uint8Array) => {
  try {
    return codec.decode(payload)
  } catch (cause) {
    throw new TamperedError({ cause })
  }
}

const decodeEntry = <Values, Name extends CodecName<Values>>(
  allowed: AllowedCodecMap<Values>[Name],
  payload: Uint8Array,
  header: ParsedHeader,
) => {
  const entry: DecodedMap<Values>[Name] = {
    codec: `${allowed.name}`,
    value: runCodec(allowed.codec, payload),
    keyId: header.keyId,
    ...(header.expiresAt == null
      ? {}
      : { expiresAt: new Date(header.expiresAt * LACRE.envelope.millisecondsPerSecond) }),
  }
  return entry
}

export const encodeToken = async <Value>(
  value: Value,
  options: EncodeOptions<Value>,
  context: EncodeContext,
) => {
  const { codec, mode, keys, purpose, expiresIn, pad } = options
  assertMode(mode)
  const { activeKeyId } = keys
  const { id: codecId } = codec
  const purposeBytes = encodePurpose(purpose)
  const expiry: HeaderExpiry =
    expiresIn == null ? {} : { expiresAt: expiryFrom(context.now, expiresIn) }
  assertKeyId(activeKeyId)
  assertCodecId(codecId)
  const payload = ownPayload(codec.encode(value))
  const isPadded = pad != null
  const body = isPadded ? padPayload(payload, normalizeBuckets(pad)) : payload
  const nonce = PROTECTIONS[mode].nonceOf(context.drawNonce)
  const header = packHeader({ mode, keyId: activeKeyId, codecId, padded: isPadded, ...expiry })
  const masterKey = await resolveMasterKey(keys, activeKeyId)
  const subkey = await deriveSubkey(masterKey, mode, subkeyInfo(mode, purposeBytes))
  return toBase64Url(
    concatBytes(header, await PROTECTIONS[mode].protect(subkey, header, body, nonce)),
  )
}

export const decodeToken = async <Values>(
  token: string,
  options: DecodeOptions<Values>,
  now: number,
) => {
  const {
    codecs,
    mode,
    keys,
    purpose,
    clockTolerance = LACRE.envelope.defaultClockTolerance,
  } = options
  assertMode(mode)
  const allowedById = allowedCodecsById(codecs)
  const purposeBytes = encodePurpose(purpose)
  assertClockTolerance(clockTolerance)
  const bytes = fromBase64Url(token)
  const header = parseHeader(bytes, mode)
  const masterKey = await resolveMasterKey(keys, header.keyId)
  const subkey = await deriveSubkey(masterKey, mode, subkeyInfo(mode, purposeBytes))
  const body = await PROTECTIONS[mode].open(
    subkey,
    bytes.subarray(0, header.length),
    bytes.subarray(header.length),
  )
  if (header.expiresAt != null) {
    assertNotExpired(header.expiresAt, now, clockTolerance)
  }
  const allowed = findAllowedCodec(allowedById, header.codecId)
  const payload = header.padded ? unpadPayload(body) : body
  return decodeEntry(allowed, payload, header)
}

const nowInSeconds = () => Math.floor(Date.now() / LACRE.envelope.millisecondsPerSecond)

export const encode = <Value>(value: Value, options: EncodeOptions<Value>): Promise<string> =>
  encodeToken(value, options, { drawNonce: randomNonce, now: nowInSeconds() })

export const decode = <Values>(
  token: string,
  options: DecodeOptions<Values>,
): Promise<Decoded<Values>> => decodeToken(token, options, nowInSeconds())
