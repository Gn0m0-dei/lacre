import { createLacre, InvalidTokenError } from '@gn0m0-dei/lacre'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { errors } from '#snippets/errors.js'
import { expiry } from '#snippets/expiry.js'
import { generatePassphrase } from '#snippets/generate-passphrase.js'
import { purpose } from '#snippets/purpose.js'
import { quickStart } from '#snippets/quick-start.js'
import { PASSPHRASE } from './token.fixtures.js'

const lacre = createLacre({ passphrase: PASSPHRASE })

const FIXED_NOW = new Date('2026-12-08T12:00:00Z')

afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the documented examples', () => {
  it('generate-passphrase prints a new text of 43 characters that createLacre accepts', async () => {
    const printed: string[] = []
    vi.spyOn(console, 'log').mockImplementation((text: string) => {
      printed.push(text)
    })
    generatePassphrase()
    generatePassphrase()
    const [passphrase = '', another = ''] = printed
    expect(printed).toHaveLength(2)
    expect(passphrase).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(another).not.toBe(passphrase)
    expect(await createLacre({ passphrase }).seal(1)).toMatch(/^I/)
  })

  it('quick-start reads LACRE_PASSPHRASE, seals the filters and opens them again', async () => {
    vi.stubEnv('LACRE_PASSPHRASE', PASSPHRASE)
    expect(await quickStart()).toEqual({
      status: ['active', 'pending'],
      minPrice: 20,
      search: 'lamp',
      page: 3,
    })
  })

  it('quick-start says what is wrong when LACRE_PASSPHRASE is not set', async () => {
    vi.stubEnv('LACRE_PASSPHRASE', undefined)
    await expect(quickStart()).rejects.toThrow('the passphrase is missing')
  })

  it('expiry gives the token an expiry seven days ahead', async () => {
    vi.useFakeTimers({ now: FIXED_NOW, toFake: ['Date'] })
    expect(await expiry(lacre)).toEqual({
      value: { invoice: 1042 },
      expiresAt: new Date('2026-12-15T12:00:00Z'),
    })
  })

  it('purpose gives a token that opens only with its purpose', async () => {
    const { token, value } = await purpose(lacre)
    expect(value).toEqual({ invoice: 1042 })
    await expect(lacre.open(token)).rejects.toThrow(InvalidTokenError)
  })

  it('errors answers 200 with the value, 410 when expired, and 404 for any other token', async () => {
    vi.useFakeTimers({ now: FIXED_NOW, toFake: ['Date'] })
    const token = await lacre.seal({ page: 3 }, { expiresIn: 60 })
    const openFilters = errors(lacre)
    const found = await openFilters(token)
    expect(found.status).toBe(200)
    expect(await found.json()).toEqual({ page: 3 })
    expect((await openFilters(token.slice(1))).status).toBe(404)
    vi.setSystemTime(FIXED_NOW.getTime() + 61_000)
    expect((await openFilters(token)).status).toBe(410)
    await expect(
      errors({ ...lacre, open: () => Promise.reject(new Error('down')) })(token),
    ).rejects.toThrow('down')
  })
})
