import { Buffer } from 'node:buffer'
import { assert, asyncProperty, constantFrom, nat, oneof, tuple, uniqueArray } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { decode, encode, encodeToken } from '#lacre/envelope.js'
import { UnknownKeyError } from '#lacre/errors.js'
import { keyring } from '#lacre/keyring.js'
import { type Decoded, type KeyLookup, type Keyring, Mode } from '#lacre/lacre.model.js'
import { RotationBoundary, VectorSource } from './fixtures.model.js'
import type {
  FavoriteValues,
  KeyIdOutcome,
  ReferenceTokenInput,
  RotationBoundaryCheck,
  RotationPropertyCase,
} from './fixtures.model.js'
import { fromHex, sequenceBytes } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import { referenceToken } from './reference.utils.js'
import { sampledLabels } from './statistics.utils.js'

const { context, vectorNonce } = FIXTURES

const { masterKey2 } = FIXTURES.keys

const { ids, payloadHex, favorites, favoritesDecoding } = FIXTURES.envelope

const { tokenEncoding } = FIXTURES.envelope.reference

const {
  standard,
  rotated,
  revoked,
  keyless,
  rotatedActiveKeyId,
  revokedKeyId,
  maxPropertyKeys,
  resolverFailure,
} = FIXTURES.keyring

const { keyLength } = FIXTURES.keyring.reference

const {
  retiredEntry,
  activeEntry,
  liveKeys,
  resolverFailures,
  reference,
  statisticsSuffix,
  propertyRuns,
} = FIXTURES.rotation

const retiredKeyId = retiredEntry.entry.keyId

const modes = Object.values(Mode)

const boundaries = Object.values(RotationBoundary)

const unknownKey: KeyIdOutcome = {}

const issueUnder = (keys: Keyring, mode: Mode, value = ids) =>
  encode(value, { ...favorites, mode, keys })

const decodeWith = (token: string, mode: Mode, keys: Keyring) =>
  decode(token, { ...favoritesDecoding, mode, keys })

const keyIdByte = (token: string) =>
  Buffer.from(token, tokenEncoding).readUInt8(reference.keyIdOffset)

const activeKeyTokenInput = (mode: Mode) => {
  const input: ReferenceTokenInput = {
    mode,
    keyId: rotatedActiveKeyId,
    codecId: FIXTURES.idSet.codecId.id,
    masterKey: masterKey2,
    purpose: FIXTURES.purpose,
    payload: fromHex(payloadHex),
    nonce: vectorNonce,
    padded: false,
  }
  return input
}

const liveStore = () => new Map(liveKeys.map(({ keyId, key }) => [keyId, key]))

const lookupIn = (store: ReadonlyMap<number, Uint8Array>, keyId: number) => {
  const key = store.get(keyId)
  const lookup: KeyLookup = key == null ? {} : { key }
  return lookup
}

const liveKeyring = (store: ReadonlyMap<number, Uint8Array>) => {
  const keys: Keyring = {
    activeKeyId: rotatedActiveKeyId,
    resolve: (keyId) => Promise.resolve(lookupIn(store, keyId)),
  }
  return keys
}

const decodeBeforeLiveRevocation = async (mode: Mode) => {
  const token = await issueUnder(standard, mode)
  return decodeWith(token, mode, liveKeyring(liveStore()))
}

const decodeAfterLiveRevocation = async (mode: Mode) => {
  const store = liveStore()
  const keys = liveKeyring(store)
  const token = await issueUnder(standard, mode)
  await decodeWith(token, mode, keys)
  store.delete(revokedKeyId)
  return decodeWith(token, mode, keys)
}

const issueAfterLiveRevocation = async (mode: Mode) => {
  const store = liveStore()
  const keys = liveKeyring(store)
  await issueUnder(keys, mode)
  store.delete(rotatedActiveKeyId)
  return issueUnder(keys, mode)
}

const needsMigration = (result: Decoded<FavoriteValues>, keys: Keyring) =>
  result.keyId !== keys.activeKeyId

const migrationFlagUnderRotation = async (issuing: Keyring, mode: Mode) => {
  const token = await issueUnder(issuing, mode)
  return needsMigration(await decodeWith(token, mode, rotated), rotated)
}

const reissueUnderRotation = async (mode: Mode) => {
  const token = await issueUnder(standard, mode)
  const { value } = await decodeWith(token, mode, rotated)
  return issueUnder(rotated, mode, value)
}

const keyFor = (keyId: number) => sequenceBytes(keyLength, keyId)

const keyringOf = (active: number, keyIds: readonly number[]) =>
  keyring({ active, keys: Object.fromEntries(keyIds.map((keyId) => [keyId, keyFor(keyId)])) })

const decodedUnder = (keyId: number) => {
  const outcome: KeyIdOutcome = { keyId }
  return outcome
}

const outcomeOf = async (decoding: Promise<Decoded<FavoriteValues>>) => {
  try {
    const { keyId } = await decoding
    return decodedUnder(keyId)
  } catch (error) {
    if (error instanceof UnknownKeyError) {
      return unknownKey
    }
    throw error
  }
}

const decodeCaseWithLacre = async ({
  mode,
  keyIds,
  activeKeyId,
  issuedKeyId,
}: RotationPropertyCase) => {
  const token = await issueUnder(keyringOf(issuedKeyId, [...keyIds, issuedKeyId]), mode)
  return outcomeOf(decodeWith(token, mode, keyringOf(activeKeyId, keyIds)))
}

const referenceOutcome = ({ keyIds, issuedKeyId }: RotationPropertyCase) =>
  keyIds.includes(issuedKeyId) ? decodedUnder(issuedKeyId) : unknownKey

const isValidKeyId = (keyId: number) =>
  keyId >= reference.lowestKeyId && keyId <= reference.highestKeyId

const adjacentOutside = (keyIds: readonly number[]) =>
  keyIds
    .flatMap((keyId) => [keyId - reference.adjacentStep, keyId + reference.adjacentStep])
    .filter((keyId) => isValidKeyId(keyId) && !keyIds.includes(keyId))

const anyMode = constantFrom(...modes)

const anyKeyId = oneof(
  constantFrom(reference.lowestKeyId, reference.highestKeyId),
  nat({ max: reference.highestKeyId }),
)

const anyKeyIds = uniqueArray(anyKeyId, {
  minLength: reference.singleKey,
  maxLength: maxPropertyKeys,
})

const anyIssuedKeyId = (keyIds: readonly number[]) =>
  oneof(constantFrom(...keyIds), constantFrom(...adjacentOutside(keyIds)), anyKeyId)

const anyRotationCase = tuple(anyMode, anyKeyIds).chain(([mode, keyIds]) =>
  tuple(constantFrom(...keyIds), anyIssuedKeyId(keyIds)).map(([activeKeyId, issuedKeyId]) => {
    const rotationCase: RotationPropertyCase = { mode, keyIds, activeKeyId, issuedKeyId }
    return rotationCase
  }),
)

const boundaryChecks: Readonly<Record<RotationBoundary, RotationBoundaryCheck>> = {
  [RotationBoundary.IssuedUnderLowest]: ({ keyIds, issuedKeyId }) =>
    issuedKeyId === reference.lowestKeyId && keyIds.includes(issuedKeyId),
  [RotationBoundary.IssuedUnderHighest]: ({ keyIds, issuedKeyId }) =>
    issuedKeyId === reference.highestKeyId && keyIds.includes(issuedKeyId),
  [RotationBoundary.IssuedUnderRetired]: ({ keyIds, activeKeyId, issuedKeyId }) =>
    issuedKeyId !== activeKeyId && keyIds.includes(issuedKeyId),
  [RotationBoundary.IssuedNextToKeyring]: ({ keyIds, issuedKeyId }) =>
    !keyIds.includes(issuedKeyId) &&
    (keyIds.includes(issuedKeyId - reference.adjacentStep) ||
      keyIds.includes(issuedKeyId + reference.adjacentStep)),
  [RotationBoundary.SingleKey]: ({ keyIds }) => keyIds.length === reference.singleKey,
}

const reachedBoundaries = (rotationCase: RotationPropertyCase) =>
  boundaries.filter((boundary) => boundaryChecks[boundary](rotationCase))

const sampledBoundaries = () =>
  sampledLabels(anyRotationCase.map(reachedBoundaries), propertyRuns, statisticsSuffix)

describe('key rotation', () => {
  describe.each(modes)('a %s token', (mode) => {
    it(`carries the active key id ${String(rotatedActiveKeyId)} of a rotated keyring in byte ${String(reference.keyIdOffset)}, as Buffer reads it (${VectorSource.KeyManagementSpec})`, async () => {
      expect(keyIdByte(await issueUnder(rotated, mode))).toBe(rotatedActiveKeyId)
    })

    it(`is what encode issues under a rotated keyring: the token node:crypto builds with key id ${String(rotatedActiveKeyId)} and its master key (${VectorSource.KeyManagementSpec})`, async () => {
      expect(await encodeToken(ids, { ...favorites, mode, keys: rotated }, context)).toBe(
        referenceToken(activeKeyTokenInput(mode)),
      )
    })

    it(`is not issued when the active key id resolves to a lookup without key: ${UnknownKeyError.name} (${VectorSource.KeyManagementSpec})`, async () => {
      await expect(issueUnder(keyless, mode)).rejects.toThrow(UnknownKeyError)
    })

    it(`issued under retired key ${String(retiredKeyId)} opens with the rotated keyring and reports key id ${String(retiredKeyId)} (${retiredEntry.source})`, async () => {
      const token = await issueUnder(standard, mode)
      expect(await decodeWith(token, mode, rotated)).toEqual(retiredEntry.entry)
    })

    it(`issued under revoked key ${String(revokedKeyId)} is rejected with ${UnknownKeyError.name} (${VectorSource.KeyManagementSpec})`, async () => {
      const token = await issueUnder(standard, mode)
      await expect(decodeWith(token, mode, revoked)).rejects.toThrow(UnknownKeyError)
    })

    it(`issued under key ${String(revokedKeyId)} opens with a resolver over a live store that still holds it (${retiredEntry.source})`, async () => {
      expect(await decodeBeforeLiveRevocation(mode)).toEqual(retiredEntry.entry)
    })

    it(`issued under key ${String(revokedKeyId)} is rejected with ${UnknownKeyError.name} by the same resolver once the live store drops it between two decodes (${VectorSource.KeyManagementSpec})`, async () => {
      await expect(decodeAfterLiveRevocation(mode)).rejects.toThrow(UnknownKeyError)
    })

    it(`is issued under the active key ${String(rotatedActiveKeyId)} of a resolver over a live store that still holds it (${VectorSource.KeyManagementSpec})`, async () => {
      expect(keyIdByte(await issueUnder(liveKeyring(liveStore()), mode))).toBe(rotatedActiveKeyId)
    })

    it(`is not issued with ${UnknownKeyError.name} by a resolver over a live store that drops the active key ${String(rotatedActiveKeyId)} between two issues (${VectorSource.KeyManagementSpec})`, async () => {
      await expect(issueAfterLiveRevocation(mode)).rejects.toThrow(UnknownKeyError)
    })

    it.each(resolverFailures)(
      'is not issued when the resolver $label an error: encode fails with that very error ($source)',
      async ({ keys }) => {
        await expect(issueUnder(keys, mode)).rejects.toBe(resolverFailure)
      },
    )

    it.each(resolverFailures)(
      'is not decoded when the resolver $label an error: decode fails with that very error ($source)',
      async ({ keys }) => {
        const token = await issueUnder(standard, mode)
        await expect(decodeWith(token, mode, keys)).rejects.toBe(resolverFailure)
      },
    )

    it(`issued under retired key ${String(retiredKeyId)} needs migration: its key id is not the active key id ${String(rotatedActiveKeyId)} (${VectorSource.KeyManagementSpec})`, async () => {
      expect(await migrationFlagUnderRotation(standard, mode)).toBe(true)
    })

    it(`issued under active key ${String(rotatedActiveKeyId)} needs no migration (${VectorSource.KeyManagementSpec})`, async () => {
      expect(await migrationFlagUnderRotation(rotated, mode)).toBe(false)
    })

    it(`issued under retired key ${String(retiredKeyId)} and re-issued with the rotated keyring reports the active key id ${String(rotatedActiveKeyId)} (${activeEntry.source})`, async () => {
      expect(await decodeWith(await reissueUnderRotation(mode), mode, rotated)).toEqual(
        activeEntry.entry,
      )
    })

    it(`issued under retired key ${String(retiredKeyId)} and re-issued with the rotated keyring still opens once key ${String(revokedKeyId)} is revoked (${activeEntry.source})`, async () => {
      expect(await decodeWith(await reissueUnderRotation(mode), mode, revoked)).toEqual(
        activeEntry.entry,
      )
    })
  })

  it(`decodes any token issued under a key id of any keyring to that key id, or fails with ${UnknownKeyError.name} exactly when the keyring lacks that id, in both modes (property)`, async () => {
    await assert(
      asyncProperty(anyRotationCase, async (rotationCase) => {
        expect(await decodeCaseWithLacre(rotationCase)).toStrictEqual(
          referenceOutcome(rotationCase),
        )
      }),
      { numRuns: propertyRuns },
    )
  })

  it.each(boundaries)(
    'generates property cases that reach the boundary "%s" (statistics)',
    (boundary) => {
      expect(sampledBoundaries()).toContain(boundary)
    },
  )
})
