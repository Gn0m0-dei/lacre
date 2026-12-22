import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createLacre } from '#repo/packages/lacre/src/lacre.ts'
import { encodeForm } from '#playground/encode.ts'
import {
  type EncodeForm,
  EncodeStatus,
  ExpiryChoice,
  FormPlace,
} from '#playground/playground.model.ts'
import {
  ENCODE_PROBLEM_CASES,
  encodeFormWith,
  EXPIRY_CASES,
  jsonValue,
  NOW,
  PASSPHRASE,
} from './forms.fixtures.ts'

const sealed = async (change: Partial<EncodeForm> = {}) => {
  const result = await encodeForm(encodeFormWith(change))
  if (result.status !== EncodeStatus.Sealed) {
    throw new Error(result.problems.map(({ message }) => message).join(' '))
  }
  return result
}

beforeEach(() => {
  vi.stubEnv('TZ', 'Europe/Madrid')
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('encodeForm', () => {
  it('seals the fields into a token that the package opens', async () => {
    const { token } = await sealed()

    await expect(createLacre({ passphrase: PASSPHRASE }).open(token)).resolves.toStrictEqual({
      value: { status: ['active', 'pending'], minPrice: 20, search: 'lamp', page: 3 },
    })
  })

  it('seals pasted JSON', async () => {
    const { token } = await sealed({ value: jsonValue('{ "ids": [5, 12] }') })

    await expect(createLacre({ passphrase: PASSPHRASE }).open(token)).resolves.toStrictEqual({
      value: { ids: [5, 12] },
    })
  })

  it('says the version, the size and that it never expires', async () => {
    const result = await sealed({ value: jsonValue('3') })

    expect(result).toStrictEqual({
      status: EncodeStatus.Sealed,
      token: result.token,
      version: 2,
      size: { characters: 47, bytes: 35 },
      expiryText: 'never',
    })
    expect(result.token).toHaveLength(47)
  })

  it.each(EXPIRY_CASES)('expires in $title', async ({ expiry, expiresAt }) => {
    const result = await sealed({ expiry })

    expect(result.expiresAt).toStrictEqual(expiresAt)
    await expect(createLacre({ passphrase: PASSPHRASE }).open(result.token)).resolves.toMatchObject(
      { expiresAt },
    )
  })

  it('writes the expiry in the time zone of the reader', async () => {
    const [, day] = EXPIRY_CASES

    const { expiryText } = await sealed(day && { expiry: day.expiry })

    expect(expiryText).toBe('11 March 2026 at 10:30:15 CET')
  })

  it('seals with the purpose', async () => {
    const { token } = await sealed({ purpose: 'invoice' })
    const lacre = createLacre({ passphrase: PASSPHRASE })

    await expect(lacre.open(token, { purpose: 'invoice' })).resolves.toHaveProperty('value')
    await expect(lacre.open(token)).rejects.toThrow('lacre: invalid token')
  })

  it.each(ENCODE_PROBLEM_CASES)('names $title', async ({ change, place, message }) => {
    await expect(encodeForm(encodeFormWith(change))).resolves.toStrictEqual({
      status: EncodeStatus.Invalid,
      problems: [{ place, message }],
    })
  })

  it('refuses the last evening of 9999 where the clocks are behind, and says a date that is true', async () => {
    vi.stubEnv('TZ', 'America/New_York')
    const expiry = (date: string) => ({ expiry: { choice: ExpiryChoice.Date, date } })

    await expect(encodeForm(encodeFormWith(expiry('9999-12-31T23:59')))).resolves.toStrictEqual({
      status: EncodeStatus.Invalid,
      problems: [
        {
          place: FormPlace.Expiry,
          message: 'That date is too far away. Choose one before 31 December 9999.',
        },
      ],
    })
    await expect(sealed(expiry('9999-12-30T23:59'))).resolves.toHaveProperty('expiresAt')
  })

  it('names the mistakes of every field at once', async () => {
    const form = encodeFormWith({
      value: jsonValue('{'),
      passphrase: 'short',
      expiry: { choice: ExpiryChoice.Date, date: '' },
      purpose: 'a'.repeat(256),
    })

    await expect(encodeForm(form)).resolves.toMatchObject({
      status: EncodeStatus.Invalid,
      problems: [
        { place: FormPlace.Json },
        { place: FormPlace.Passphrase },
        { place: FormPlace.Expiry },
        { place: FormPlace.Purpose },
      ],
    })
  })

  it('derives no key while only the value changes', async () => {
    await sealed()
    const derive = vi.spyOn(crypto.subtle, 'deriveBits')

    await sealed({ value: jsonValue('1') })
    await sealed({ value: jsonValue('12') })

    expect(
      derive.mock.calls.filter(([algorithm]) => JSON.stringify(algorithm).includes('PBKDF2')),
    ).toStrictEqual([])
  })
})
