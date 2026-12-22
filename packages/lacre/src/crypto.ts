import { concatBytes } from './concat-bytes.js'
import { InvalidTokenError } from './errors.js'
import { LACRE } from './lacre.config.js'
import type { TokenCipher } from './lacre.model.js'

const tokenInfo = concatBytes(
  new TextEncoder().encode(LACRE.crypto.label),
  Uint8Array.of(LACRE.crypto.labelEnd),
)

export const drawRandom = () => crypto.getRandomValues(new Uint8Array(LACRE.token.randomLength))

export const deriveTokenCipher = async (
  mainKey: CryptoKey,
  random: Uint8Array<ArrayBuffer>,
  purpose: Uint8Array,
  version: Uint8Array<ArrayBuffer>,
) => {
  const { hkdf, hash, aesGcm, keyFormat, usage, keyLength, keyAndNonceBits, tagBits } = LACRE.crypto
  const params: HkdfParams = {
    name: hkdf,
    hash,
    salt: random,
    info: concatBytes(tokenInfo, purpose),
  }
  const keyAndNonce = await crypto.subtle.deriveBits(params, mainKey, keyAndNonceBits)
  const cipher: TokenCipher = {
    key: await crypto.subtle.importKey(keyFormat, keyAndNonce.slice(0, keyLength), aesGcm, false, [
      usage.encrypt,
      usage.decrypt,
    ]),
    params: {
      name: aesGcm,
      iv: keyAndNonce.slice(keyLength),
      additionalData: version,
      tagLength: tagBits,
    },
  }
  return cipher
}

export const encryptContent = async (
  { key, params }: TokenCipher,
  content: Uint8Array<ArrayBuffer>,
) => new Uint8Array(await crypto.subtle.encrypt(params, key, content))

export const decryptContent = async (
  { key, params }: TokenCipher,
  sealed: Uint8Array<ArrayBuffer>,
) => {
  const content = await crypto.subtle.decrypt(params, key, sealed).catch((error: Error) => {
    throw error.name === LACRE.crypto.authenticationFailure ? new InvalidTokenError() : error
  })
  return new Uint8Array(content)
}
