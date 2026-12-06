import { TamperedError } from './errors.js'
import { LACRE } from './lacre.config.js'

export const toBase64Url = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    .replaceAll(LACRE.base64url.standardPlus, LACRE.base64url.urlMinus)
    .replaceAll(LACRE.base64url.standardSlash, LACRE.base64url.urlUnderscore)
    .replace(LACRE.base64url.trailingPadding, '')

export const fromBase64Url = (text: string) => {
  const isMalformed =
    !LACRE.base64url.alphabet.test(text) ||
    text.length % LACRE.base64url.blockLength === LACRE.base64url.invalidRemainder
  if (isMalformed) {
    throw new TamperedError()
  }
  const standardText = text
    .replaceAll(LACRE.base64url.urlMinus, LACRE.base64url.standardPlus)
    .replaceAll(LACRE.base64url.urlUnderscore, LACRE.base64url.standardSlash)
  const bytes = Uint8Array.from(atob(standardText), (character) => character.charCodeAt(0))
  const isCanonical = toBase64Url(bytes) === text
  if (!isCanonical) {
    throw new TamperedError()
  }
  return bytes
}
