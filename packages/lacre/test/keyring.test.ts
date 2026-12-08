import { Buffer } from 'node:buffer'
import {
  array,
  assert,
  asyncProperty,
  constant,
  constantFrom,
  double,
  integer,
  nat,
  oneof,
  property,
  string,
  tuple,
  uint8Array,
  uniqueArray,
} from 'fast-check'
import type { Arbitrary } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { UnknownKeyError } from '#lacre/errors.js'
import { keyring as publicKeyring } from '#lacre/index.js'
import { assertKeyId, keyring, resolveMasterKey } from '#lacre/keyring.js'
import type { KeyLookup, Keyring, KeyringConfig } from '#lacre/lacre.model.js'
import { VectorSource } from './fixtures.model.js'
import type {
  ByteIterator,
  ByteViewCase,
  KeyEntry,
  KeyringPropertyCase,
  KeyTextEntry,
} from './fixtures.model.js'
import { toHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const {
  standard,
  rotated,
  revoked,
  rotatedActiveKeyId,
  unlistedKeyId,
  revokedKeyId,
  invalidKeyLengths,
  viewCases,
  keyIdBoundaries,
  keyLengthBoundaries,
  nonCanonicalKeyIdTexts,
  passphrase,
  marginByte,
  reference,
  maxPropertyKeyId,
  maxPropertyKeyLength,
  maxPropertyKeys,
  maxPropertyMarginBytes,
  resolverFailure,
  disclosure,
} = FIXTURES.keyring

const { masterKey1 } = FIXTURES.keys

const emptyLookup: KeyLookup = {}

const lengthKey: keyof Uint8Array = 'length'

const lookupOf = (key: Uint8Array) => {
  const lookup: KeyLookup = { key }
  return lookup
}

const keyringOf = (resolve: Keyring['resolve']) => {
  const keys: Keyring = { activeKeyId: rotatedActiveKeyId, resolve }
  return keys
}

const resolvingTo = (lookup: KeyLookup) => keyringOf(() => Promise.resolve(lookup))

const complementOf = (bytes: Uint8Array) => bytes.map((byte) => ~byte)

const overwrite = (bytes: Uint8Array) => {
  bytes.set(complementOf(bytes))
}

const embedInLargerBuffer = (
  { allocate }: ByteViewCase,
  before: Uint8Array,
  content: Uint8Array,
  after: Uint8Array,
) =>
  allocate([...before, ...content, ...after]).subarray(
    before.length,
    before.length + content.length,
  )

const marginOf = (length: number) => new Uint8Array(length).fill(marginByte)

const keyViewOf = (viewCase: ByteViewCase) =>
  embedInLargerBuffer(viewCase, marginOf(reference.keyLength), masterKey1, marginOf(1))

const configOf = (active: number, key: Uint8Array) => {
  const config: KeyringConfig = { active, keys: { [active]: key } }
  return config
}

const disclosedKeyring = keyring(configOf(disclosure.activeKeyId, disclosure.key))

const disclosedKeyForms = [
  toHex(disclosure.key),
  Buffer.from(disclosure.key).toString(disclosure.textEncoding),
  disclosure.keyText,
  String(Array.from(disclosure.key)),
]

const keyFormsIn = (text: string) => {
  const unspaced = text.replaceAll(disclosure.whitespace, '')
  return disclosedKeyForms.filter((form) => unspaced.includes(form))
}

const resolvedHexAfterOverwrite = async (key: Uint8Array) => {
  const keys = keyring(configOf(rotatedActiveKeyId, key))
  overwrite(key)
  return toHex(await resolveMasterKey(keys, rotatedActiveKeyId))
}

const keyClaimingLength = (length: number) => {
  const claimedLength: TypedPropertyDescriptor<number> = { value: length }
  return Object.defineProperty(new Uint8Array(), lengthKey, claimedLength)
}

const keyIteratingAs = (text: string) => {
  const iterator: TypedPropertyDescriptor<ByteIterator> = {
    value: () => Array.from(text, (character) => Number(character)).values(),
  }
  return Object.defineProperty(new Uint8Array(), Symbol.iterator, iterator)
}

const resolvedHexAfterOverwritingTheResolverKey = async (key: Uint8Array) => {
  const masterKey = await resolveMasterKey(resolvingTo(lookupOf(key)), rotatedActiveKeyId)
  overwrite(key)
  return toHex(masterKey)
}

const resolvedHexAfterDeletingFromConfig = async () => {
  const callerKeys: Record<number, Uint8Array> = {
    [rotatedActiveKeyId]: Uint8Array.from(masterKey1),
  }
  const keys = keyring({ active: rotatedActiveKeyId, keys: callerKeys })
  delete callerKeys[rotatedActiveKeyId]
  return toHex(await resolveMasterKey(keys, rotatedActiveKeyId))
}

const resolvedHexAfterOverwritingAResolvedKey = async () => {
  const { key = new Uint8Array() } = await standard.resolve(standard.activeKeyId)
  overwrite(key)
  return toHex(await resolveMasterKey(standard, standard.activeKeyId))
}

const referenceIsKeyId = (keyId: number) => (keyId & reference.keyIdMask) === keyId

const validKeyIdTexts = new Set(
  Array.from({ length: reference.keyIdCount }, (_entry, keyId) => String(keyId)),
)

const referenceAcceptsConfig = ({ active, keys }: KeyringConfig) =>
  referenceIsKeyId(active) &&
  Object.hasOwn(keys, String(active)) &&
  Object.keys(keys).every((keyId) => validKeyIdTexts.has(keyId)) &&
  Object.values(keys).every((key) => key.length === reference.keyLength)

const referenceLookup = ({ entries, keyId }: KeyringPropertyCase) => {
  const entry = entries.find((candidate) => candidate.keyId === keyId)
  return entry == null ? emptyLookup : lookupOf(entry.key)
}

const acceptsKeyId = (keyId: number) => {
  try {
    assertKeyId(keyId)
    return true
  } catch (error) {
    if (error instanceof RangeError) {
      return false
    }
    throw error
  }
}

const acceptsConfig = (config: KeyringConfig) => {
  try {
    keyring(config)
    return true
  } catch (error) {
    if (error instanceof RangeError) {
      return false
    }
    throw error
  }
}

const resolvesMasterKey = async (keys: Keyring) => {
  try {
    await resolveMasterKey(keys, keys.activeKeyId)
    return true
  } catch (error) {
    if (error instanceof RangeError) {
      return false
    }
    throw error
  }
}

const textEntryOf = ({ keyId, key }: KeyEntry) => {
  const entry: KeyTextEntry = { keyIdText: String(keyId), key }
  return entry
}

const configFrom = (active: number, entries: readonly KeyTextEntry[]) => {
  const config: KeyringConfig = {
    active,
    keys: Object.fromEntries(entries.map(({ keyIdText, key }) => [keyIdText, key])),
  }
  return config
}

const anyKeyId = oneof(
  constantFrom(...keyIdBoundaries),
  integer({ min: -maxPropertyKeyId, max: maxPropertyKeyId }),
  double(),
)

const anyKeyLength = oneof(constantFrom(...keyLengthBoundaries), nat({ max: maxPropertyKeyLength }))

const anyMasterKey = uint8Array({ minLength: reference.keyLength, maxLength: reference.keyLength })

const anyMargin = uint8Array({ maxLength: maxPropertyMarginBytes })

const anyKeyViewCase = tuple(constantFrom(...viewCases), anyMargin, anyMasterKey, anyMargin)

const anyKeyIdText = oneof(anyKeyId.map(String), constantFrom(...nonCanonicalKeyIdTexts), string())

const anyKeyTextEntry = tuple(anyKeyIdText, oneof(constant(reference.keyLength), anyKeyLength)).map(
  ([keyIdText, length]) => {
    const entry: KeyTextEntry = { keyIdText, key: new Uint8Array(length) }
    return entry
  },
)

const anyValidKeyId = nat({ max: reference.keyIdMask })

const anyKeyEntries = uniqueArray(
  tuple(anyValidKeyId, anyMasterKey).map(([keyId, key]) => {
    const entry: KeyEntry = { keyId, key }
    return entry
  }),
  { minLength: 1, maxLength: maxPropertyKeys, selector: ({ keyId }) => keyId },
)

const keyIdsOf = (entries: readonly KeyTextEntry[]) =>
  entries.map(({ keyIdText }) => Number(keyIdText))

const activeAmong = (entries: readonly KeyTextEntry[], others: Arbitrary<number>) =>
  oneof(constantFrom(...keyIdsOf(entries), rotatedActiveKeyId), others).map((active) =>
    configFrom(active, entries),
  )

const anyKeyTextEntries = anyKeyEntries.map((entries) => entries.map(textEntryOf))

const anyValidConfig = anyKeyTextEntries.chain((entries) =>
  activeAmong(entries, constantFrom(...keyIdsOf(entries))),
)

const anyNearlyValidConfig = tuple(anyKeyTextEntries, anyKeyTextEntry).chain(([entries, extra]) =>
  activeAmong([...entries, extra], anyKeyId),
)

const anyLooseConfig = array(anyKeyTextEntry, { maxLength: maxPropertyKeys }).chain((entries) =>
  activeAmong(entries, anyKeyId),
)

const anyConfig = oneof(anyValidConfig, anyNearlyValidConfig, anyLooseConfig)

const anyKeyringCase = anyKeyEntries
  .chain((entries) => {
    const keyIds = entries.map(({ keyId }) => keyId)
    return tuple(
      constant(entries),
      constantFrom(...keyIds),
      oneof(constantFrom(...keyIds), anyValidKeyId, anyKeyId),
    )
  })
  .map(([entries, active, keyId]) => {
    const keyringCase: KeyringPropertyCase = {
      entries,
      config: configFrom(active, entries.map(textEntryOf)),
      keyId,
    }
    return keyringCase
  })

describe('keyring', () => {
  it(`exposes the active key id of a rotated keyring (${VectorSource.KeyManagementSpec})`, () => {
    expect(rotated.activeKeyId).toBe(rotatedActiveKeyId)
  })

  it.each(FIXTURES.keyring.rotatedResolutions)(
    'resolves the $label of a rotated keyring to a lookup with its master key ($source)',
    async ({ keyId, key }) => {
      expect(await rotated.resolve(keyId)).toStrictEqual(lookupOf(key))
    },
  )

  it(`resolves a key id the keyring does not list to a lookup without key (${VectorSource.KeyManagementSpec})`, async () => {
    expect(await standard.resolve(unlistedKeyId)).toStrictEqual(emptyLookup)
  })

  it(`resolves a key removed from the keyring to a lookup without key (${VectorSource.KeyManagementSpec})`, async () => {
    expect(await revoked.resolve(revokedKeyId)).toStrictEqual(emptyLookup)
  })

  it.each(FIXTURES.keyring.validConfigs)('accepts $label ($source)', ({ config }) => {
    expect(keyring(config).activeKeyId).toBe(config.active)
  })

  it.each(FIXTURES.keyring.invalidConfigs)(
    `rejects $label with a ${RangeError.name} ($source)`,
    ({ config }) => {
      expect(() => keyring(config)).toThrow(RangeError)
    },
  )

  it(`resolves the master key of the active key id (${VectorSource.KeyManagementSpec})`, async () => {
    expect(toHex(await resolveMasterKey(standard, standard.activeKeyId))).toBe(toHex(masterKey1))
  })

  it(`rejects a key id the keyring does not list with ${UnknownKeyError.name} (${VectorSource.KeyManagementSpec})`, async () => {
    await expect(resolveMasterKey(standard, unlistedKeyId)).rejects.toThrow(UnknownKeyError)
  })

  it(`rejects a key removed from the keyring with ${UnknownKeyError.name} (${VectorSource.KeyManagementSpec})`, async () => {
    await expect(resolveMasterKey(revoked, revokedKeyId)).rejects.toThrow(UnknownKeyError)
  })

  it(`rejects a lookup without key from a custom resolver with ${UnknownKeyError.name} (${VectorSource.V1CorePlan})`, async () => {
    await expect(resolveMasterKey(resolvingTo(emptyLookup), rotatedActiveKeyId)).rejects.toThrow(
      UnknownKeyError,
    )
  })

  it.each(invalidKeyLengths)(
    `rejects a resolved key of %i bytes with a ${RangeError.name} (${VectorSource.KeyManagementSpec})`,
    async (length) => {
      await expect(
        resolveMasterKey(resolvingTo(lookupOf(new Uint8Array(length))), rotatedActiveKeyId),
      ).rejects.toThrow(RangeError)
    },
  )

  it(`lets an error the resolver rejects with through as the same object (${VectorSource.KeyManagementSpec})`, async () => {
    await expect(
      resolveMasterKey(
        keyringOf(() => Promise.reject(resolverFailure)),
        rotatedActiveKeyId,
      ),
    ).rejects.toBe(resolverFailure)
  })

  it(`lets an error the resolver throws through as the same object (${VectorSource.KeyManagementSpec})`, async () => {
    const throwing = keyringOf(() => {
      throw resolverFailure
    })
    await expect(resolveMasterKey(throwing, rotatedActiveKeyId)).rejects.toBe(resolverFailure)
  })

  it.each(viewCases)(
    `resolves a master key held as a $label inside a larger buffer to exactly its bytes (${VectorSource.V1CorePlan})`,
    async (viewCase) => {
      const keys = resolvingTo(lookupOf(keyViewOf(viewCase)))
      expect(toHex(await resolveMasterKey(keys, rotatedActiveKeyId))).toBe(toHex(masterKey1))
    },
  )

  it.each(viewCases)(
    `keeps the master key when the caller overwrites the $label it built the keyring from (${VectorSource.V1CorePlan})`,
    async (viewCase) => {
      expect(await resolvedHexAfterOverwrite(keyViewOf(viewCase))).toBe(toHex(masterKey1))
    },
  )

  it(`rejects a resolved key whose length property claims ${String(reference.keyLength)} bytes while it holds none with a ${RangeError.name} (${VectorSource.KeyManagementSpec})`, async () => {
    await expect(
      resolveMasterKey(
        resolvingTo(lookupOf(keyClaimingLength(reference.keyLength))),
        rotatedActiveKeyId,
      ),
    ).rejects.toThrow(RangeError)
  })

  it(`rejects a keyring key that iterates as the ${String(passphrase.length)} characters of a passphrase while it holds no bytes with a ${RangeError.name} (${VectorSource.KeyManagementSpec})`, () => {
    expect(() => keyring(configOf(rotatedActiveKeyId, keyIteratingAs(passphrase)))).toThrow(
      RangeError,
    )
  })

  it(`rejects a resolved key that iterates as the ${String(passphrase.length)} characters of a passphrase while it holds no bytes with a ${RangeError.name} (${VectorSource.KeyManagementSpec})`, async () => {
    await expect(
      resolveMasterKey(resolvingTo(lookupOf(keyIteratingAs(passphrase))), rotatedActiveKeyId),
    ).rejects.toThrow(RangeError)
  })

  it.each(viewCases)(
    `resolves a master key of its own that the caller's later overwrite of the resolver's $label does not change (${VectorSource.V1CorePlan})`,
    async (viewCase) => {
      expect(await resolvedHexAfterOverwritingTheResolverKey(keyViewOf(viewCase))).toBe(
        toHex(masterKey1),
      )
    },
  )

  it(`keeps a key the caller deletes from the config after building (snapshot, ${VectorSource.V1CorePlan})`, async () => {
    expect(await resolvedHexAfterDeletingFromConfig()).toBe(toHex(masterKey1))
  })

  it(`keeps the master key when the caller overwrites a key the keyring resolved (${VectorSource.V1CorePlan})`, async () => {
    expect(await resolvedHexAfterOverwritingAResolvedKey()).toBe(toHex(masterKey1))
  })

  it(`serializes a keyring with JSON.stringify to its active key id alone (${VectorSource.KeyManagementSpec})`, () => {
    expect(JSON.stringify(disclosedKeyring)).toBe(disclosure.json)
  })

  it.each(disclosure.renderings)(
    `never prints or serializes a master key through $label (${VectorSource.KeyManagementSpec})`,
    ({ render }) => {
      expect(keyFormsIn(render(disclosedKeyring))).toStrictEqual([])
    },
  )

  it(`refuses to structuredClone a keyring with a ${DOMException.name} (${VectorSource.KeyManagementSpec})`, () => {
    expect(() => structuredClone(disclosedKeyring)).toThrow(DOMException)
  })

  it('exports the keyring helper from the package entry', () => {
    expect(publicKeyring).toBe(keyring)
  })

  it(`accepts a key id exactly when it is an integer from 0 to 255, as a byte mask check does (property)`, () => {
    assert(
      property(anyKeyId, (keyId) => {
        expect(acceptsKeyId(keyId)).toBe(referenceIsKeyId(keyId))
      }),
    )
  })

  it('accepts a keyring config exactly when every key id is the canonical text of a byte, every key is 32 bytes and the active key is listed (property)', () => {
    assert(
      property(anyConfig, (config) => {
        expect(acceptsConfig(config)).toBe(referenceAcceptsConfig(config))
      }),
    )
  })

  it('resolves any key id of any valid keyring to its listed key or to a lookup without key (property)', async () => {
    await assert(
      asyncProperty(anyKeyringCase, async (keyringCase) => {
        expect(await keyring(keyringCase.config).resolve(keyringCase.keyId)).toStrictEqual(
          referenceLookup(keyringCase),
        )
      }),
    )
  })

  it('resolves a master key exactly when the resolver returns 32 bytes (property)', async () => {
    await assert(
      asyncProperty(anyKeyLength, async (length) => {
        expect(await resolvesMasterKey(resolvingTo(lookupOf(new Uint8Array(length))))).toBe(
          length === reference.keyLength,
        )
      }),
    )
  })

  it('keeps any master key, of any view kind inside a larger buffer, when the caller overwrites it after building the keyring (property)', async () => {
    await assert(
      asyncProperty(anyKeyViewCase, async ([viewCase, before, content, after]) => {
        expect(
          await resolvedHexAfterOverwrite(embedInLargerBuffer(viewCase, before, content, after)),
        ).toBe(toHex(content))
      }),
    )
  })
})
