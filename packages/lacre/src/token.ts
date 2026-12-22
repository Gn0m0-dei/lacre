import { fromBase64Url, toBase64Url } from './base64url.js'
import { concatBytes } from './concat-bytes.js'
import { decryptContent, deriveTokenCipher, encryptContent } from './crypto.js'
import { ExpiredError, InvalidTokenError, VersionError } from './errors.js'
import { LACRE } from './lacre.config.js'
import type {
  Content,
  LacreValue,
  OpenContext,
  Opened,
  OpenOptions,
  SealableValue,
  SealContext,
  SealOptions,
  TokenParts,
} from './lacre.model.js'
import { decodeValues, MalformedContentError } from './value-reader.js'
import { encodeValue } from './value-writer.js'

const textEncoder = new TextEncoder()

const encodePurpose = (purpose: string) => {
  if (typeof purpose !== 'string') {
    throw new TypeError(LACRE.argumentMessages.purposeType)
  }
  const encoded = textEncoder.encode(purpose)
  const isValidPurpose =
    !LACRE.value.loneSurrogate.test(purpose) &&
    encoded.length >= LACRE.purpose.minBytes &&
    encoded.length <= LACRE.purpose.maxBytes
  if (!isValidPurpose) {
    throw new RangeError(LACRE.argumentMessages.purposeLength)
  }
  return encoded
}

const assertOptions = (options: SealOptions) => {
  if (typeof options !== 'object' || options === null) {
    throw new TypeError(LACRE.argumentMessages.optionsType)
  }
}

const purposeBytesOf = ({ purpose }: OpenOptions) =>
  purpose === undefined ? new Uint8Array() : encodePurpose(purpose)

const isExpiry = (expiry: number) =>
  Number.isInteger(expiry) && expiry >= 0 && expiry <= LACRE.expiry.max

const expiryAfter = (now: number, expiresIn: number) => {
  const isValidLifetime =
    Number.isSafeInteger(expiresIn) && expiresIn > 0 && isExpiry(now + expiresIn)
  if (!isValidLifetime) {
    throw new RangeError(LACRE.argumentMessages.lifetime)
  }
  return now + expiresIn
}

const parseToken = (token: string) => {
  const { version, versionShift, versionByte, randomOffset, sealedOffset, minLength } = LACRE.token
  const bytes = fromBase64Url(token)
  const [firstByte] = bytes
  if (firstByte === undefined) {
    throw new InvalidTokenError()
  }
  if (firstByte >> versionShift !== version) {
    throw new VersionError()
  }
  if (bytes.length < minLength || firstByte !== versionByte) {
    throw new InvalidTokenError()
  }
  const parts: TokenParts = {
    version: bytes.subarray(0, randomOffset),
    random: bytes.subarray(randomOffset, sealedOffset),
    sealed: bytes.subarray(sealedOffset),
  }
  return parts
}

const decodeContent = (content: Uint8Array): readonly LacreValue[] => {
  try {
    return decodeValues(content)
  } catch (error) {
    if (error instanceof MalformedContentError) {
      throw new InvalidTokenError()
    }
    throw error
  }
}

const readContent = (bytes: Uint8Array) => {
  const [expiry, value, ...leftOver] = decodeContent(bytes)
  const isValidExpiry = expiry === null || (typeof expiry === 'number' && isExpiry(expiry))
  if (!isValidExpiry || value === undefined || leftOver.length) {
    throw new InvalidTokenError()
  }
  const content: Content = { expiry, value }
  return content
}

export const sealWith = async (
  value: SealableValue,
  options: SealOptions,
  { mainKey, random, now }: SealContext,
) => {
  assertOptions(options)
  const { expiresIn } = options
  const purpose = purposeBytesOf(options)
  const expiry = expiresIn === undefined ? null : expiryAfter(now, expiresIn)
  const content = concatBytes(encodeValue(expiry), encodeValue(value))
  const version = Uint8Array.of(LACRE.token.versionByte)
  const cipher = await deriveTokenCipher(await mainKey, random, purpose, version)
  return toBase64Url(concatBytes(version, random, await encryptContent(cipher, content)))
}

export const openWith = async (
  token: string,
  options: OpenOptions,
  { mainKey, now }: OpenContext,
) => {
  if (typeof token !== 'string') {
    throw new TypeError(LACRE.argumentMessages.tokenType)
  }
  assertOptions(options)
  const purpose = purposeBytesOf(options)
  const { version, random, sealed } = parseToken(token)
  const cipher = await deriveTokenCipher(await mainKey, random, purpose, version)
  const { expiry, value } = readContent(await decryptContent(cipher, sealed))
  if (expiry === null) {
    const opened: Opened = { value }
    return opened
  }
  const expiresAt = new Date(expiry * LACRE.expiry.millisecondsPerSecond)
  if (now > expiry) {
    throw new ExpiredError(expiresAt)
  }
  const opened: Opened = { value, expiresAt }
  return opened
}
