import { Buffer } from 'node:buffer'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { bytes, decode, encode, idSet, keyring, Mode, UnknownKeyError } from '#lacre/index.js'
import type { Keyring } from '#lacre/index.js'
import { codec, SortDirection } from '#snippets/codec.js'
import { codecs } from '#snippets/codecs.js'
import { errors } from '#snippets/errors.js'
import { expiry } from '#snippets/expiry.js'
import { generateKey } from '#snippets/generate-key.js'
import { padding } from '#snippets/padding.js'
import { quickStart } from '#snippets/quick-start.js'
import { reissue } from '#snippets/reissue.js'
import { resolver } from '#snippets/resolver.js'
import { rotation } from '#snippets/rotation.js'

const MASTER_KEY_1 = new Uint8Array(32).fill(1)
const MASTER_KEY_2 = new Uint8Array(32).fill(2)
const FAVORITES = 'favorites'
const FAVORITE_IDS = [5, 12, 87]
const SEVEN_DAYS_IN_MILLISECONDS = 7 * 24 * 60 * 60 * 1000
const FIXED_NOW = new Date('2026-12-08T12:00:00Z')
const HTTP_OK = 200
const HTTP_NOT_FOUND = 404

const keysWith = (active: number): Keyring =>
  keyring({ active, keys: { 1: MASTER_KEY_1, 2: MASTER_KEY_2 } })

const sealedFavorites = (keys: Keyring, ids: readonly number[] = FAVORITE_IDS) =>
  encode(ids, { codec: idSet, mode: Mode.Seal, keys, purpose: FAVORITES })

const openFavorites = (token: string, keys: Keyring) =>
  decode(token, { codecs: { favorites: idSet }, mode: Mode.Seal, keys, purpose: FAVORITES })

const changedCharacter = (token: string) =>
  `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`

afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('the documented examples', () => {
  it('generate-key makes 32 random bytes as base64url text', () => {
    const masterKey = generateKey()

    expect(masterKey).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(Buffer.from(masterKey, 'base64url')).toHaveLength(32)
    expect(generateKey()).not.toBe(masterKey)
  })

  it('quick-start loads LACRE_MASTER_KEY, seals the favorite ids and opens them again', async () => {
    vi.stubEnv('LACRE_MASTER_KEY', Buffer.from(MASTER_KEY_1).toString('base64url'))

    const result = await quickStart()

    expect(result).toEqual({ codec: FAVORITES, keyId: 1, value: FAVORITE_IDS })
  })

  it('expiry gives the token an expiry seven days ahead', async () => {
    vi.useFakeTimers({ now: FIXED_NOW, toFake: ['Date'] })
    const keys = keysWith(1)

    const result = await openFavorites(await expiry(keys), keys)

    expect(result.value).toEqual(FAVORITE_IDS)
    expect(result.expiresAt).toEqual(new Date(FIXED_NOW.getTime() + SEVEN_DAYS_IN_MILLISECONDS))
  })

  it('padding gives a token the same length for one id and for three', async () => {
    const keys = keysWith(1)
    const token = await padding(keys)
    const oneId = await encode([5], {
      codec: idSet,
      mode: Mode.Seal,
      keys,
      purpose: FAVORITES,
      pad: [64, 128, 256],
    })

    expect((await openFavorites(token, keys)).value).toEqual(FAVORITE_IDS)
    expect(token).toHaveLength(oneId.length)
  })

  it('rotation still opens a token issued while key 1 was active', async () => {
    const token = await sealedFavorites(keysWith(1))

    const result = await openFavorites(token, rotation(MASTER_KEY_1, MASTER_KEY_2))

    expect(result.keyId).toBe(1)
  })

  it('resolver loads the active key 2 and fails on a key id the store does not hold', async () => {
    const keys = resolver(async (keyId) => (keyId === 2 ? { key: MASTER_KEY_2 } : {}))

    const result = await openFavorites(await sealedFavorites(keys), keys)
    const keyOneToken = await sealedFavorites(keysWith(1))

    expect(result.keyId).toBe(2)
    await expect(openFavorites(keyOneToken, keys)).rejects.toBeInstanceOf(UnknownKeyError)
  })

  it('reissue moves a key-1 token to key 2 and keeps a key-2 token', async () => {
    const keys = keysWith(2)
    const currentToken = reissue(keys)
    const keyOneToken = await sealedFavorites(keysWith(1))
    const keyTwoToken = await sealedFavorites(keys)

    const reissued = await openFavorites(await currentToken(keyOneToken), keys)

    expect(reissued).toMatchObject({ keyId: 2, value: FAVORITE_IDS })
    expect(await currentToken(keyTwoToken)).toBe(keyTwoToken)
  })

  it('codecs names the codec that opened the token and reads legacy bytes as ids', async () => {
    const keys = keysWith(1)
    const legacyToken = await encode(new TextEncoder().encode('5,12,87'), {
      codec: bytes,
      mode: Mode.Seal,
      keys,
      purpose: FAVORITES,
    })
    const parseLegacyFavorites = (legacy: Uint8Array) =>
      new TextDecoder().decode(legacy).split(',').map(Number)

    const current = await codecs(keys, await sealedFavorites(keys), parseLegacyFavorites)
    const legacy = await codecs(keys, legacyToken, parseLegacyFavorites)

    expect(current).toEqual({ codec: FAVORITES, favorites: FAVORITE_IDS })
    expect(legacy).toEqual({ codec: 'legacy', favorites: FAVORITE_IDS })
  })

  it('errors answers 200 with the ids, 404 for a changed token, and lets a resolver failure through', async () => {
    const keys = keysWith(1)
    const token = await sealedFavorites(keys)
    const outage = new Error('key store unreachable')
    const unreachable: Keyring = {
      activeKeyId: 1,
      resolve: () => Promise.reject(outage),
    }

    const found = await errors(keys)(token)
    const notFound = await errors(keys)(changedCharacter(token))

    expect(found.status).toBe(HTTP_OK)
    expect(await found.json()).toEqual(FAVORITE_IDS)
    expect(notFound.status).toBe(HTTP_NOT_FOUND)
    await expect(errors(unreachable)(token)).rejects.toBe(outage)
  })

  it('codec signs a page cursor and opens it again', async () => {
    const result = await codec(keysWith(1))

    expect(result).toEqual({
      codec: 'cursor',
      keyId: 1,
      value: { direction: SortDirection.Descending, position: 4200 },
    })
  })
})
