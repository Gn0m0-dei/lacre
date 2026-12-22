import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { decodeForm, tokenIn } from '#playground/decode.ts'
import { encodeForm } from '#playground/encode.ts'
import { DecodeStatus, EncodeStatus, FormPlace } from '#playground/playground.model.ts'
import {
  BRAND_TITLE,
  EMAIL_CASES,
  NO_TOKEN_CASES,
  OLD_TOKEN,
  SHORT_TOKEN,
  SHORT_VALUE,
  TOKEN,
  TWO_TOKENS_CASES,
  VALUE,
  WRAPPING_CASES,
} from './decode.fixtures.ts'
import {
  DECODE_PROBLEM_CASES,
  decodeFormWith,
  encodeFormWith,
  jsonValue,
  NOW,
} from './forms.fixtures.ts'
import { negativeVector, positiveVector, VECTORS } from './vectors.fixtures.ts'

const VALUE_TEXT = `{
  "page": 3,
  "owner": "0190a6e2-7c3b-7d4e-8f50-61728394a5b6",
  "price": {
    "max": 150.5,
    "min": 20
  },
  "search": null,
  "status": [
    "active",
    "pending"
  ],
  "inStock": true
}`

const DOES_NOT_OPEN =
  'It does not open. The passphrase is not the right one, the token was changed or is not complete, or it was made with a purpose. There is no way to tell which.'

const PURPOSE_HINT =
  'If the token was made with a purpose, type it here exactly as it was written. If not, leave this empty.'

beforeEach(() => {
  vi.stubEnv('TZ', 'Europe/Madrid')
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('tokenIn', () => {
  describe.each([...WRAPPING_CASES, ...EMAIL_CASES])('with $title', ({ wrap }) => {
    it.each(VECTORS.positive)('finds the token $name', ({ token }) => {
      expect(tokenIn(wrap(token))).toBe(token)
    })
  })

  it('finds an older token in a link', () => {
    expect(tokenIn(`https://shop.example/open/${OLD_TOKEN}`)).toBe(OLD_TOKEN)
  })

  it('finds what is left of a cut token, before an older one', () => {
    const cut = TOKEN.slice(0, 22)

    expect(tokenIn(`https://shop.example/open/${OLD_TOKEN}/${cut}`)).toBe(cut)
  })

  it.each(TWO_TOKENS_CASES)('takes the longest of two, with $title', ({ text }) => {
    expect(tokenIn(text)).toBe(TOKEN)
  })

  it.each(NO_TOKEN_CASES)('finds none in $title', ({ text }) => {
    expect(tokenIn(text)).toBe('')
  })
})

describe('decodeForm', () => {
  it('gives everything inside a token that never expires', async () => {
    await expect(decodeForm(decodeFormWith({ token: TOKEN }))).resolves.toStrictEqual({
      status: DecodeStatus.Opened,
      message: 'It opens. This is everything inside.',
      token: TOKEN,
      value: VALUE,
      valueText: VALUE_TEXT,
      expiryText: 'never',
      version: 2,
      size: { characters: TOKEN.length, bytes: Buffer.from(TOKEN, 'base64url').length },
    })
  })

  it('opens the token of a whole link', async () => {
    await expect(
      decodeForm(decodeFormWith({ token: ` https://shop.example/?filters=${TOKEN}\n` })),
    ).resolves.toMatchObject({ status: DecodeStatus.Opened, token: TOKEN, value: VALUE })
  })

  it.each([
    `https://shop.example/${BRAND_TITLE}/${SHORT_TOKEN}`,
    `https://shop.example/${SHORT_TOKEN.slice(0, 50)}\n${SHORT_TOKEN.slice(50)}?page=3`,
    `${SHORT_TOKEN}\nThanks`,
    `${SHORT_TOKEN}\n${TOKEN.slice(0, -1)}`,
  ])('opens the one that opens of all that could be the token: %s', async (token) => {
    await expect(decodeForm(decodeFormWith({ token }))).resolves.toMatchObject({
      status: DecodeStatus.Opened,
      token: SHORT_TOKEN,
      value: SHORT_VALUE,
    })
  })

  it.each(EMAIL_CASES)('opens the token of $title', async ({ wrap }) => {
    await expect(decodeForm(decodeFormWith({ token: wrap(TOKEN) }))).resolves.toMatchObject({
      status: DecodeStatus.Opened,
      token: TOKEN,
    })
  })

  it('prefers a token that opens to an expired one, wherever each one is', async () => {
    const { token: expired } = positiveVector('expiry')
    const texts = [`${expired}, ${SHORT_TOKEN}`, `${SHORT_TOKEN}, ${expired}`]
    const results = await Promise.all(texts.map((token) => decodeForm(decodeFormWith({ token }))))

    expect(results).toMatchObject(
      texts.map(() => ({ status: DecodeStatus.Opened, token: SHORT_TOKEN })),
    )
  })

  it('prefers an expired token to one that does not open', async () => {
    const { token: expired } = positiveVector('expiry')
    const { token: altered } = negativeVector('tag-bit-changed')

    await expect(
      decodeForm(decodeFormWith({ token: `${altered}, ${expired}` })),
    ).resolves.toMatchObject({ status: DecodeStatus.Expired, token: expired })
  })

  it('gives the date of a token that has not expired', async () => {
    vi.setSystemTime(new Date('2026-01-01T01:00:00.999Z'))
    const { token } = positiveVector('expiry')

    await expect(decodeForm(decodeFormWith({ token }))).resolves.toMatchObject({
      status: DecodeStatus.Opened,
      expiresAt: new Date('2026-01-01T01:00:00Z'),
      expiryText: '1 January 2026 at 02:00:00 CET',
    })
  })

  it('shows the value of an expired token, marked as expired', async () => {
    vi.setSystemTime(new Date('2026-01-01T01:00:01Z'))
    const { token, value } = positiveVector('expiry')

    await expect(decodeForm(decodeFormWith({ token }))).resolves.toMatchObject({
      status: DecodeStatus.Expired,
      message:
        'This token expired on 1 January 2026 at 02:00:00 CET. The passphrase is right, so this page still shows what was inside, but an application that uses lacre refuses it.',
      value,
      expiresAt: new Date('2026-01-01T01:00:00Z'),
      version: 2,
    })
  })

  it('shows the value of an expired token that has a purpose', async () => {
    const { token, value } = positiveVector('expiry-and-purpose')

    await expect(decodeForm(decodeFormWith({ token, purpose: 'invoice' }))).resolves.toMatchObject({
      status: DecodeStatus.Expired,
      value,
    })
  })

  it.each(['passphrase-wrong', 'tag-bit-changed', 'cut-by-one-byte', 'purpose-missing'])(
    'says the same of %s, and asks for a purpose',
    async (name) => {
      const { token, passphrase } = negativeVector(name)

      await expect(decodeForm(decodeFormWith({ token, passphrase }))).resolves.toStrictEqual({
        status: DecodeStatus.Unopened,
        token,
        message: DOES_NOT_OPEN,
        purposeHint: PURPOSE_HINT,
      })
    },
  )

  it('opens once the purpose is typed', async () => {
    const { token, value } = positiveVector('purpose')

    await expect(decodeForm(decodeFormWith({ token, purpose: 'invoice' }))).resolves.toMatchObject({
      status: DecodeStatus.Opened,
      value,
    })
  })

  it('counts the purpose among the causes when there is one', async () => {
    const { token } = positiveVector('purpose')

    await expect(decodeForm(decodeFormWith({ token, purpose: 'Invoice' }))).resolves.toMatchObject({
      status: DecodeStatus.Unopened,
      message:
        'It does not open. The passphrase or the purpose is not the right one, or the token was changed or is not complete. There is no way to tell which.',
    })
  })

  it('says that a token of version 1 is older, before any passphrase', async () => {
    await expect(
      decodeForm(decodeFormWith({ token: OLD_TOKEN, passphrase: '' })),
    ).resolves.toStrictEqual({
      status: DecodeStatus.OldVersion,
      token: OLD_TOKEN,
      message:
        'This looks like a token of version 1 of lacre, and this page only opens version 2. Open it with version 1, or make it again.',
    })
  })

  it.each(DECODE_PROBLEM_CASES)('names $title', async ({ change, place, message }) => {
    await expect(decodeForm(decodeFormWith(change))).resolves.toStrictEqual({
      status: DecodeStatus.Invalid,
      problems: [{ place, message }],
    })
  })

  it('asks for the passphrase when it is missing', async () => {
    await expect(
      decodeForm(decodeFormWith({ token: TOKEN, passphrase: '' })),
    ).resolves.toStrictEqual({
      status: DecodeStatus.Invalid,
      problems: [{ place: FormPlace.Passphrase, message: 'Type the passphrase.' }],
    })
  })

  it('names a purpose that is too long', async () => {
    await expect(
      decodeForm(decodeFormWith({ token: TOKEN, purpose: 'a'.repeat(256) })),
    ).resolves.toMatchObject({ problems: [{ place: FormPlace.Purpose }] })
  })

  it.each(['null', '0', 'false', '""', '[]', '{ "a": { "b": [1.5, null] } }'])(
    'opens what Encode seals from %s',
    async (json) => {
      const result = await encodeForm(encodeFormWith({ value: jsonValue(json) }))
      const token = result.status === EncodeStatus.Sealed ? result.token : ''

      await expect(decodeForm(decodeFormWith({ token }))).resolves.toMatchObject({
        status: DecodeStatus.Opened,
        valueText: JSON.stringify(JSON.parse(json), null, 2),
      })
    },
  )
})
