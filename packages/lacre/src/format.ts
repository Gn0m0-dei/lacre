import { TamperedError, VersionError } from './errors.js'
import { LACRE } from './lacre.config.js'
import { type Header, HeaderFlag, type Mode, type ParsedHeader } from './lacre.model.js'

export const wireMode = (mode: Mode) => LACRE.modes[mode].wireMode

const headerLength = (hasExpiry: boolean) =>
  LACRE.format.baseHeaderLength + (hasExpiry ? LACRE.format.expiryLength : 0)

export const packHeader = (header: Header) => {
  const hasExpiry = header.expiresAt != null
  const output = new Uint8Array(headerLength(hasExpiry))
  const view = new DataView(output.buffer)
  const flags = (hasExpiry ? HeaderFlag.Expires : 0) | (header.padded ? HeaderFlag.Padded : 0)
  const first =
    (LACRE.format.version << LACRE.layout.versionShift) |
    (wireMode(header.mode) << LACRE.layout.modeShift) |
    flags
  view.setUint8(LACRE.layout.first, first)
  view.setUint8(LACRE.layout.keyId, header.keyId)
  view.setUint8(LACRE.layout.codecId, header.codecId)
  if (header.expiresAt != null) {
    view.setUint32(LACRE.layout.expiry, header.expiresAt)
  }
  return output
}

export const parseHeader = (token: Uint8Array, expectedMode: Mode) => {
  if (!token.length) {
    throw new TamperedError()
  }
  const view = new DataView(token.buffer, token.byteOffset, token.byteLength)
  const first = view.getUint8(LACRE.layout.first)
  if (first >> LACRE.layout.versionShift !== LACRE.format.version) {
    throw new VersionError()
  }
  const isExpectedMode =
    ((first >> LACRE.layout.modeShift) & LACRE.layout.modeMask) === wireMode(expectedMode)
  if (!isExpectedMode) {
    throw new TamperedError()
  }
  const hasExpiry = Boolean(first & HeaderFlag.Expires)
  const length = headerLength(hasExpiry)
  const isLongEnough =
    token.length >= length + LACRE.modes[expectedMode].nonceLength + LACRE.format.tagLength
  if (!isLongEnough) {
    throw new TamperedError()
  }
  const header: ParsedHeader = {
    mode: expectedMode,
    keyId: view.getUint8(LACRE.layout.keyId),
    codecId: view.getUint8(LACRE.layout.codecId),
    padded: Boolean(first & HeaderFlag.Padded),
    length,
    ...(hasExpiry ? { expiresAt: view.getUint32(LACRE.layout.expiry) } : {}),
  }
  return header
}
