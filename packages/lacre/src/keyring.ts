import { UnknownKeyError } from './errors.js'
import { LACRE } from './lacre.config.js'
import type { KeyLookup, Keyring, KeyringConfig } from './lacre.model.js'
import { ownBytes } from './own-bytes.js'

const keyIdError = () => new RangeError('lacre: key ids must be integers from 0 to 255')

export const assertKeyId = (keyId: number) => {
  const isValidKeyId =
    Number.isInteger(keyId) && keyId >= LACRE.format.minKeyId && keyId <= LACRE.format.maxKeyId
  if (!isValidKeyId) {
    throw keyIdError()
  }
}

const keyIdOf = (text: string) => {
  const keyId = Number(text)
  const isCanonical = String(keyId) === text
  if (!isCanonical) {
    throw keyIdError()
  }
  return keyId
}

const assertKeyLength = (key: Uint8Array) => {
  if (key.length !== LACRE.format.keyLength) {
    throw new RangeError('lacre: master keys must be 32 bytes')
  }
}

export const keyring = ({ active, keys }: KeyringConfig): Keyring => {
  const entries = new Map(
    Object.entries(keys).map(([keyIdText, key]) => [keyIdOf(keyIdText), ownBytes(key)]),
  )
  entries.forEach((key, keyId) => {
    assertKeyId(keyId)
    assertKeyLength(key)
  })
  assertKeyId(active)
  if (!entries.has(active)) {
    throw new RangeError('lacre: the active key must be in the keyring')
  }
  return {
    activeKeyId: active,
    resolve: (keyId) => {
      const key = entries.get(keyId)
      const lookup: KeyLookup = key == null ? {} : { key: ownBytes(key) }
      return Promise.resolve(lookup)
    },
  }
}

export const resolveMasterKey = async (keys: Keyring, keyId: number) => {
  const { key } = await keys.resolve(keyId)
  if (key == null) {
    throw new UnknownKeyError()
  }
  const masterKey = ownBytes(key)
  assertKeyLength(masterKey)
  return masterKey
}
