import { inspect } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { fromBase64Url } from '#lacre/base64url.js'
import { ExpiredError, InvalidTokenError } from '#lacre/errors.js'
import { createLacre } from '#lacre/lacre.js'
import { lacreOf, sealOptionsOf } from './token.adapter.js'
import { PASSPHRASE } from './token.fixtures.js'

const lacre = lacreOf(PASSPHRASE)

const filters = { status: ['active', 'pending'], price: { min: 20, max: 150.5 }, search: null }

const pbkdf2Calls = (calls: Parameters<SubtleCrypto['deriveBits']>[]) =>
  calls.filter(([algorithm]) => typeof algorithm === 'object' && algorithm.name === 'PBKDF2')

const nextTask = () => new Promise((resolve) => setImmediate(resolve))

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('createLacre', () => {
  it('seals a value and opens it again', async () => {
    expect(await lacre.open(await lacre.seal(filters))).toEqual({ value: filters })
  })

  it('gives the expiry back as a date, and refuses the token after it', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-22T12:00:00.900Z'), toFake: ['Date'] })
    const token = await lacre.seal(1, { expiresIn: 60 })
    const expiresAt = new Date('2026-12-22T12:01:00Z')
    vi.setSystemTime('2026-12-22T12:01:00.999Z')
    expect(await lacre.open(token)).toEqual({ value: 1, expiresAt })
    vi.setSystemTime('2026-12-22T12:01:01Z')
    await expect(lacre.open(token)).rejects.toThrow(new ExpiredError(expiresAt))
  })

  it('opens a token only with its purpose', async () => {
    const token = await lacre.seal(1, { purpose: 'favorites' })
    expect(await lacre.open(token, { purpose: 'favorites' })).toEqual({ value: 1 })
    await expect(lacre.open(token, { purpose: 'invoice' })).rejects.toThrow(InvalidTokenError)
    await expect(lacre.open(token)).rejects.toThrow(InvalidTokenError)
  })

  it.each(['3600', '"invoice"', 'null', 'true', '() => 1'])(
    'refuses options that are %s, on sealing and on opening',
    async (script) => {
      const token = await lacre.seal(1)
      const error = new TypeError(
        'lacre: the options must be an object, such as { purpose: "invoice" }',
      )
      await expect(lacre.seal(1, sealOptionsOf(script))).rejects.toThrow(error)
      await expect(lacre.open(token, sealOptionsOf(script))).rejects.toThrow(error)
    },
  )

  it('draws 16 new random bytes for every token', async () => {
    const tokens = await Promise.all(Array.from({ length: 100 }, () => lacre.seal(1)))
    const randoms = tokens.map((token) => String(fromBase64Url(token).subarray(1, 17)))
    expect(new Set(randoms).size).toBe(tokens.length)
  })

  it('issues no token when the random source fails', async () => {
    const failure = new Error('no entropy')
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(() => {
      throw failure
    })
    await expect(lacre.seal(1)).rejects.toBe(failure)
  })

  it('refuses a value that does not fit with an error that says where', async () => {
    const text = 'secret\ud83d'
    await expect(lacre.seal({ user: { name: text } })).rejects.toThrow(
      new RangeError('lacre: the value at user.name must be well-formed Unicode text'),
    )
  })
})

describe('the slow derivation', () => {
  it('starts in createLacre and runs once for 1,000 tokens', async () => {
    const importKey = vi.spyOn(crypto.subtle, 'importKey')
    const deriveBits = vi.spyOn(crypto.subtle, 'deriveBits')
    const instance = createLacre({ passphrase: PASSPHRASE })
    expect(importKey).toHaveBeenCalledTimes(1)
    const tokens = await Promise.all(Array.from({ length: 500 }, (_entry, id) => instance.seal(id)))
    const opened = await Promise.all(tokens.map((token) => instance.open(token)))
    expect(opened.map(({ value }) => value)).toEqual(tokens.map((_token, id) => id))
    expect(pbkdf2Calls(deriveBits.mock.calls)).toHaveLength(1)
  })

  it('gives its failure to every seal and open, and never as an unhandled rejection', async () => {
    const token = await lacre.seal(1)
    const failure = new Error('PBKDF2 is not available')
    const unhandled = vi.fn<() => void>()
    process.on('unhandledRejection', unhandled)
    vi.spyOn(crypto.subtle, 'deriveBits').mockRejectedValueOnce(failure)
    const instance = createLacre({ passphrase: PASSPHRASE })
    await nextTask()
    await nextTask()
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
    await expect(instance.seal(1)).rejects.toBe(failure)
    await expect(instance.open(token)).rejects.toBe(failure)
  })
})

describe('the instance', () => {
  it('shows only its two methods when it is printed, serialized, listed or spread', () => {
    const printed = inspect(lacre, { depth: Infinity, showHidden: true, getters: true })
    expect(printed).not.toContain(PASSPHRASE)
    expect(printed).not.toMatch(/CryptoKey|Promise|passphrase|mainKey/)
    expect(JSON.stringify(lacre)).toBe('{}')
    expect(Reflect.ownKeys(lacre)).toEqual(['seal', 'open'])
    expect(Object.keys({ ...lacre })).toEqual(['seal', 'open'])
  })

  it('cannot be cloned, and the failure shows no secret', () => {
    expect(() => structuredClone(lacre)).toThrow(/could not be cloned/)
    expect(() => structuredClone(lacre)).not.toThrow(PASSPHRASE)
  })

  it('works when its methods are taken out of it', async () => {
    const { seal, open } = lacre
    expect(await open(await seal(filters))).toEqual({ value: filters })
  })
})
