import { Mode } from '@gn0m0-dei/lacre'
import { LATENCY } from './latency.config.js'
import type { SubkeyImporters } from './latency.model.js'

const { derivation } = LATENCY

const textEncoder = new TextEncoder()

const subkeyInfo = (mode: Mode, purpose: string) =>
  Uint8Array.from([
    ...textEncoder.encode(derivation.infoPrefix),
    derivation.infoSeparator,
    derivation.wireModes[mode],
    ...textEncoder.encode(purpose),
  ])

const subkeyImporters: SubkeyImporters = {
  [Mode.Sign]: (subkey) => {
    const algorithm: HmacImportParams = { name: derivation.hmac, hash: derivation.hash }
    return crypto.subtle.importKey(derivation.keyFormat, subkey, algorithm, false, [
      derivation.signUsage,
    ])
  },
  [Mode.Seal]: (subkey) =>
    crypto.subtle.importKey(derivation.keyFormat, subkey, derivation.aesGcm, false, [
      derivation.encryptUsage,
    ]),
}

const deriveSubkeyBytes = async (
  masterKey: Uint8Array<ArrayBuffer>,
  mode: Mode,
  purpose: string,
) => {
  const params: HkdfParams = {
    name: derivation.hkdf,
    hash: derivation.hash,
    salt: new Uint8Array(),
    info: subkeyInfo(mode, purpose),
  }
  const baseKey = await crypto.subtle.importKey(
    derivation.keyFormat,
    masterKey,
    derivation.hkdf,
    false,
    [derivation.deriveBitsUsage],
  )
  return new Uint8Array(await crypto.subtle.deriveBits(params, baseKey, derivation.subkeyBits))
}

export const deriveSubkey = async (
  masterKey: Uint8Array<ArrayBuffer>,
  mode: Mode,
  purpose: string,
) => subkeyImporters[mode](await deriveSubkeyBytes(masterKey, mode, purpose))
