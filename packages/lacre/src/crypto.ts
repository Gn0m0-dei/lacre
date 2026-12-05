import { concatBytes } from './concat-bytes.js'
import { TamperedError } from './errors.js'
import { wireMode } from './format.js'
import { LACRE } from './lacre.config.js'
import { Mode } from './lacre.model.js'

const textEncoder = new TextEncoder()

const ownBytes = (bytes: Uint8Array) => new Uint8Array(bytes)

const aesKey = (subkey: Uint8Array, usage: KeyUsage) =>
  crypto.subtle.importKey(LACRE.crypto.keyFormat, ownBytes(subkey), LACRE.crypto.aesGcm, false, [
    usage,
  ])

const gcmParams = (nonce: Uint8Array, additionalData: Uint8Array) => {
  const params: AesGcmParams = {
    name: LACRE.crypto.aesGcm,
    iv: ownBytes(nonce),
    additionalData: ownBytes(additionalData),
    tagLength: LACRE.crypto.gcmTagBits,
  }
  return params
}

export const subkeyInfo = (mode: Mode, purpose: Uint8Array) =>
  concatBytes(
    textEncoder.encode(LACRE.crypto.infoPrefix),
    Uint8Array.of(LACRE.crypto.infoSeparator, wireMode(mode)),
    purpose,
  )

export const deriveSubkey = async (masterKey: Uint8Array, info: Uint8Array) => {
  const params: HkdfParams = {
    name: LACRE.crypto.hkdf,
    hash: LACRE.crypto.hash,
    salt: new Uint8Array(),
    info: ownBytes(info),
  }
  const baseKey = await crypto.subtle.importKey(
    LACRE.crypto.keyFormat,
    ownBytes(masterKey),
    LACRE.crypto.hkdf,
    false,
    [LACRE.crypto.usage.deriveBits],
  )
  return new Uint8Array(await crypto.subtle.deriveBits(params, baseKey, LACRE.crypto.subkeyBits))
}

export const hmacTag = async (subkey: Uint8Array, data: Uint8Array) => {
  const algorithm: HmacImportParams = { name: LACRE.crypto.hmac, hash: LACRE.crypto.hash }
  const ownData = ownBytes(data)
  const key = await crypto.subtle.importKey(
    LACRE.crypto.keyFormat,
    ownBytes(subkey),
    algorithm,
    false,
    [LACRE.crypto.usage.sign],
  )
  return new Uint8Array(await crypto.subtle.sign(LACRE.crypto.hmac, key, ownData)).slice(
    0,
    LACRE.format.tagLength,
  )
}

export const sealBytes = async (
  subkey: Uint8Array,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  additionalData: Uint8Array,
) => {
  const params = gcmParams(nonce, additionalData)
  const ownPlaintext = ownBytes(plaintext)
  const key = await aesKey(subkey, LACRE.crypto.usage.encrypt)
  return new Uint8Array(await crypto.subtle.encrypt(params, key, ownPlaintext))
}

export const openBytes = async (
  subkey: Uint8Array,
  nonce: Uint8Array,
  sealed: Uint8Array,
  additionalData: Uint8Array,
) => {
  const params = gcmParams(nonce, additionalData)
  const ownSealed = ownBytes(sealed)
  const key = await aesKey(subkey, LACRE.crypto.usage.decrypt)
  try {
    return new Uint8Array(await crypto.subtle.decrypt(params, key, ownSealed))
  } catch {
    throw new TamperedError()
  }
}

export const randomNonce = () =>
  crypto.getRandomValues(new Uint8Array(LACRE.modes[Mode.Seal].nonceLength))

export const constantTimeEqual = (left: Uint8Array, right: Uint8Array) => {
  if (left.length !== right.length) {
    return false
  }
  const rightView = new DataView(right.buffer, right.byteOffset, right.byteLength)
  return !left.reduce(
    (difference, byte, index) => difference | (byte ^ rightView.getUint8(index)),
    0,
  )
}
