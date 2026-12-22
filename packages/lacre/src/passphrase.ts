import { LACRE } from './lacre.config.js'

const textEncoder = new TextEncoder()

export const assertPassphrase = (passphrase: string | undefined) => {
  if (typeof passphrase !== 'string') {
    throw new TypeError(LACRE.argumentMessages.passphraseType)
  }
  const isValidPassphrase =
    !LACRE.value.loneSurrogate.test(passphrase) &&
    Array.from(passphrase).length >= LACRE.passphrase.minCodePoints
  if (!isValidPassphrase) {
    throw new RangeError(LACRE.argumentMessages.passphraseLength)
  }
  return passphrase
}

export const deriveMainKey = async (passphrase: string) => {
  const { pbkdf2, hkdf, hash, keyFormat, usage, label, iterations, mainKeyBits } = LACRE.crypto
  const params: Pbkdf2Params = { name: pbkdf2, hash, salt: textEncoder.encode(label), iterations }
  const password = await crypto.subtle.importKey(
    keyFormat,
    textEncoder.encode(passphrase),
    pbkdf2,
    false,
    [usage.deriveBits],
  )
  const mainKey = await crypto.subtle.deriveBits(params, password, mainKeyBits)
  return crypto.subtle.importKey(keyFormat, mainKey, hkdf, false, [usage.deriveBits])
}
