import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { fromBase64Url } from '#lacre/base64url.js'
import { ExpiredError, InvalidTokenError } from '#lacre/errors.js'
import type { Opened, SealableValue, SealOptions } from '#lacre/lacre.model.js'
import { openWith, sealWith } from '#lacre/token.js'
import { encodeValue } from '#lacre/value-writer.js'
import { mainKeyOf, sealOptionsOf, textOf } from './token.adapter.js'
import {
  MAX_EXPIRY,
  NOT_TEXT,
  NOW,
  PASSPHRASE,
  WRONG_LIFETIMES,
  WRONG_PURPOSES,
} from './token.fixtures.js'

const random = new Uint8Array(16).fill(7)

const seal = (value: SealableValue, options: SealOptions = {}, now = NOW) =>
  sealWith(value, options, { mainKey: mainKeyOf(PASSPHRASE), random, now })

const open = (token: string, purpose = 'invoice', now = NOW) =>
  openWith(token, { purpose }, { mainKey: mainKeyOf(PASSPHRASE), now })

const failureOf = async (opening: Promise<Opened>) => {
  try {
    await opening
  } catch (error) {
    if (error instanceof Error) {
      return error
    }
  }
  throw new Error('the token opened')
}

const lifetimeError = new RangeError(
  'lacre: expiresIn must be a whole number of seconds, at least 1, that ends by the year 9999',
)

describe('sealWith', () => {
  it('adds 34 bytes to the value when there is no expiry', async () => {
    const value = { page: 3, search: 'lamp' }
    expect(fromBase64Url(await seal(value))).toHaveLength(encodeValue(value).length + 34)
  })

  it.each(WRONG_LIFETIMES)('refuses a lifetime of %s', async (script) => {
    await expect(seal(1, sealOptionsOf(`{ expiresIn: ${script} }`))).rejects.toThrow(lifetimeError)
  })

  it('refuses a lifetime that ends after the year 9999, and accepts the last second', async () => {
    const expiresIn = MAX_EXPIRY - NOW
    await expect(seal(1, { expiresIn: expiresIn + 1 })).rejects.toThrow(lifetimeError)
    await expect(seal(1, { expiresIn: Number.MAX_SAFE_INTEGER })).rejects.toThrow(lifetimeError)
    expect(await open(await seal(1, { expiresIn, purpose: 'invoice' }))).toEqual({
      value: 1,
      expiresAt: new Date('9999-12-31T23:59:59Z'),
    })
  })

  it.each(WRONG_PURPOSES)('refuses $label', async ({ script }) => {
    await expect(seal(1, { purpose: textOf(script) })).rejects.toThrow(
      new RangeError('lacre: the purpose must be well-formed Unicode text of 1 to 255 UTF-8 bytes'),
    )
  })

  it.each(['null', '1', 'new String("invoice")'])(
    'refuses a purpose of %s, which is not text',
    async (script) => {
      await expect(seal(1, { purpose: textOf(script) })).rejects.toThrow(
        new TypeError('lacre: the purpose must be text'),
      )
    },
  )

  it('takes an undefined option as an absent one', async () => {
    const options = sealOptionsOf('{ purpose: undefined, expiresIn: undefined }')
    expect(await seal(1, options)).toBe(await seal(1))
  })

  it('seals the value as it was when it was called', async () => {
    const filters = { page: 1 }
    const token = seal(filters, { purpose: 'invoice' })
    filters.page = 2
    expect(await open(await token)).toEqual({ value: { page: 1 } })
  })
})

describe('openWith', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lets a failure of the platform in the decryption through', async () => {
    const token = await seal({ page: 1 }, { purpose: 'invoice' })
    const failure = new DOMException('AES-GCM is not available', 'NotSupportedError')
    vi.spyOn(crypto.subtle, 'decrypt').mockRejectedValueOnce(failure)
    await expect(open(token)).rejects.toBe(failure)
  })

  it('lets a failure that is not of the token through', async () => {
    const token = await seal({ page: 1 }, { purpose: 'invoice' })
    const failure = new Error('out of memory')
    vi.spyOn(Object, 'fromEntries').mockImplementationOnce(() => {
      throw failure
    })
    await expect(open(token)).rejects.toBe(failure)
  })

  it.each(NOT_TEXT)('refuses a token that is $label with a TypeError', async ({ script }) => {
    await expect(open(textOf(script))).rejects.toThrow(
      new TypeError('lacre: the token must be text'),
    )
  })

  it.each(WRONG_PURPOSES)('refuses $label before it reads the token', async ({ script }) => {
    await expect(open('not a token', textOf(script))).rejects.toThrow(RangeError)
  })

  it('accepts a purpose of 255 bytes', async () => {
    const purpose = 'a'.repeat(255)
    expect(await open(await seal(1, { purpose }), purpose)).toEqual({ value: 1 })
  })

  it('opens in the second of the expiry, and in the next one fails with the date only', async () => {
    const token = await seal({ secret: 'value' }, { purpose: 'invoice', expiresIn: 60 })
    const expiresAt = new Date((NOW + 60) * 1000)
    expect(await open(token, 'invoice', NOW + 60)).toEqual({
      value: { secret: 'value' },
      expiresAt,
    })
    const failure = open(token, 'invoice', NOW + 61)
    await expect(failure).rejects.toThrow(ExpiredError)
    await expect(failure).rejects.toMatchObject({ expiresAt, message: 'lacre: token expired' })
    expect(Object.getOwnPropertyNames(await failureOf(failure)).toSorted()).toEqual([
      'expiresAt',
      'message',
      'name',
      'stack',
    ])
  })

  it('gives failures that differ in nothing but the stack', async () => {
    const token = await seal({ page: 1 }, { purpose: 'invoice' })
    const failures = await Promise.all(
      [
        open(token, 'favorites'),
        open(`${token}=`),
        open(token.slice(0, 8)),
        open(''),
        openWith(token, { purpose: 'invoice' }, { mainKey: mainKeyOf(`${PASSPHRASE}!`), now: NOW }),
      ].map(failureOf),
    )
    failures.forEach((failure) => {
      expect(failure).toBeInstanceOf(InvalidTokenError)
      expect(failure.message).toBe('lacre: invalid token')
      expect(Object.getOwnPropertyNames(failure).toSorted()).toEqual(['message', 'name', 'stack'])
    })
  })
})
