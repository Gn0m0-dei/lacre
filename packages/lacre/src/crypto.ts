import { concatBytes } from './concat-bytes.js'
import { TamperedError } from './errors.js'
import { wireMode } from './format.js'
import { LACRE } from './lacre.config.js'
import { Mode, type SubkeyUse } from './lacre.model.js'
import { ownBytes } from './own-bytes.js'

const textEncoder = new TextEncoder()

const gcmParams = (nonce: Uint8Array, additionalData: Uint8Array) => {
  const params: AesGcmParams = {
    name: LACRE.crypto.aesGcm,
    iv: ownBytes(nonce),
    additionalData: ownBytes(additionalData),
    tagLength: LACRE.crypto.gcmTagBits,
  }
  return params
}

const SUBKEY_USES: Readonly<Record<Mode, SubkeyUse>> = Object.freeze({
  [Mode.Sign]: Object.freeze({
    algorithm: {
      name: LACRE.crypto.hmac,
      hash: LACRE.crypto.hash,
      length: LACRE.crypto.subkeyBits,
    },
    usages: [LACRE.crypto.usage.sign],
  }),
  [Mode.Seal]: Object.freeze({
    algorithm: { name: LACRE.crypto.aesGcm, length: LACRE.crypto.subkeyBits },
    usages: [LACRE.crypto.usage.encrypt, LACRE.crypto.usage.decrypt],
  }),
})

export const subkeyInfo = (mode: Mode, purpose: Uint8Array) =>
  concatBytes(
    textEncoder.encode(LACRE.crypto.infoPrefix),
    Uint8Array.of(LACRE.crypto.infoSeparator, wireMode(mode)),
    purpose,
  )

export const deriveSubkey = async (masterKey: Uint8Array, mode: Mode, info: Uint8Array) => {
  const params: HkdfParams = {
    name: LACRE.crypto.hkdf,
    hash: LACRE.crypto.hash,
    salt: new Uint8Array(),
    info: ownBytes(info),
  }
  const { algorithm, usages } = SUBKEY_USES[mode]
  const baseKey = await crypto.subtle.importKey(
    LACRE.crypto.keyFormat,
    ownBytes(masterKey),
    LACRE.crypto.hkdf,
    false,
    [LACRE.crypto.usage.deriveKey],
  )
  return crypto.subtle.deriveKey(params, baseKey, algorithm, false, [...usages])
}

export const hmacTag = async (subkey: CryptoKey, data: Uint8Array) =>
  new Uint8Array(await crypto.subtle.sign(LACRE.crypto.hmac, subkey, ownBytes(data))).slice(
    0,
    LACRE.format.tagLength,
  )

export const sealBytes = async (
  subkey: CryptoKey,
  nonce: Uint8Array,
  plaintext: Uint8Array,
  additionalData: Uint8Array,
) =>
  new Uint8Array(
    await crypto.subtle.encrypt(gcmParams(nonce, additionalData), subkey, ownBytes(plaintext)),
  )

export const openBytes = async (
  subkey: CryptoKey,
  nonce: Uint8Array,
  sealed: Uint8Array,
  additionalData: Uint8Array,
) => {
  const params = gcmParams(nonce, additionalData)
  const ownSealed = ownBytes(sealed)
  try {
    return new Uint8Array(await crypto.subtle.decrypt(params, subkey, ownSealed))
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
