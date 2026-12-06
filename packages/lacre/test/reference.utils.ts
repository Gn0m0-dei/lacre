import { Buffer } from 'node:buffer'
import { createCipheriv, createHmac, hkdfSync } from 'node:crypto'
import { Mode } from '#lacre/lacre.model.js'
import type { ReferenceProtection, ReferenceTokenInput } from './fixtures.model.js'
import { fromHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const cryptoReference = FIXTURES.crypto.reference

const headerReference = FIXTURES.format.reference

const { tokenEncoding } = FIXTURES.envelope.reference

export const utf8Of = (text: string) => Buffer.from(text, cryptoReference.textEncoding)

export const referenceFirstByte = (mode: Mode, padded: boolean) =>
  headerReference.version * headerReference.versionWeight +
  headerReference.wireModes[mode] * headerReference.modeWeight +
  (padded ? headerReference.paddedWeight : 0)

const referenceInfo = (mode: Mode, purposeText: string) =>
  Buffer.concat([
    utf8Of(cryptoReference.infoLabel),
    Buffer.of(cryptoReference.infoSeparator, cryptoReference.wireModes[mode]),
    utf8Of(purposeText),
  ])

const referenceSubkey = (masterKey: Uint8Array, mode: Mode, purposeText: string) =>
  new Uint8Array(
    hkdfSync(
      cryptoReference.hash,
      masterKey,
      new Uint8Array(),
      referenceInfo(mode, purposeText),
      cryptoReference.subkeyLength,
    ),
  )

const referenceSign: ReferenceProtection = (subkey, header, payload) =>
  Buffer.concat([
    payload,
    createHmac(cryptoReference.hash, subkey)
      .update(header)
      .update(payload)
      .digest()
      .subarray(0, cryptoReference.tagLength),
  ])

const referenceSeal: ReferenceProtection = (subkey, header, payload, nonce) => {
  const cipher = createCipheriv(cryptoReference.cipher, subkey, nonce, {
    authTagLength: cryptoReference.tagLength,
  })
  cipher.setAAD(header)
  return Buffer.concat([nonce, cipher.update(payload), cipher.final(), cipher.getAuthTag()])
}

const referenceProtections: Readonly<Record<Mode, ReferenceProtection>> = {
  [Mode.Sign]: referenceSign,
  [Mode.Seal]: referenceSeal,
}

export const referenceToken = (input: ReferenceTokenInput) => {
  const header = Buffer.of(
    input.firstByte ?? referenceFirstByte(input.mode, input.padded),
    input.keyId,
    input.codecId,
  )
  const subkey = referenceSubkey(input.masterKey, input.mode, input.purpose)
  const body = referenceProtections[input.mode](subkey, header, input.payload, input.nonce)
  return Buffer.concat([header, body]).toString(tokenEncoding)
}

export const referencePaddedBytesToken = (mode: Mode, purposeText: string, paddedHex: string) => {
  const input: ReferenceTokenInput = {
    mode,
    keyId: FIXTURES.keyring.standard.activeKeyId,
    codecId: FIXTURES.bytes.codecId.id,
    masterKey: FIXTURES.keys.masterKey1,
    purpose: purposeText,
    payload: fromHex(paddedHex),
    nonce: FIXTURES.context.nonce,
    padded: true,
  }
  return referenceToken(input)
}

export const referenceBucketFor = (length: number, sizes: readonly number[]) =>
  Math.min(...sizes.filter((size) => size > length))

export const referenceLargest = (sizes: readonly number[]) => Math.max(...sizes)
