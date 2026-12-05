import { Buffer } from 'node:buffer'
import { assert, constantFrom, oneof, property, string, uint8Array } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { fromBase64Url, toBase64Url } from '#lacre/base64url.js'
import { TamperedError } from '#lacre/errors.js'
import { VectorSource } from './fixtures.model.js'
import type { Base64UrlOutcome } from './fixtures.model.js'
import { fromHex, toHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const sampleBytes = (length: number) =>
  Uint8Array.from({ length }, (_entry, index) => (index * 37 + length) % 256)

const decodeWithLacre = (text: string) => {
  try {
    const accepted: Base64UrlOutcome = { bytes: fromBase64Url(text) }
    return accepted
  } catch (error) {
    if (error instanceof TamperedError) {
      const rejected: Base64UrlOutcome = {}
      return rejected
    }
    throw error
  }
}

const isCanonicalForBuffer = (text: string) => {
  const { urlSafeText, blockLength, invalidLengthRemainder } = FIXTURES.base64url
  const isUrlSafe = urlSafeText.test(text)
  const hasValidLength = text.length % blockLength !== invalidLengthRemainder
  const reencodesToItself = Buffer.from(text, 'base64url').toString('base64url') === text
  return isUrlSafe && hasValidLength && reencodesToItself
}

const decodeWithBuffer = (text: string) => {
  const accepted: Base64UrlOutcome = { bytes: Uint8Array.from(Buffer.from(text, 'base64url')) }
  const rejected: Base64UrlOutcome = {}
  return isCanonicalForBuffer(text) ? accepted : rejected
}

describe('base64url', () => {
  it.each(FIXTURES.base64url.roundTripLengths)('round-trips %i bytes', (length) => {
    expect(fromBase64Url(toBase64Url(sampleBytes(length)))).toEqual(sampleBytes(length))
  })

  it(`round-trips ${String(FIXTURES.base64url.largeLength)} bytes`, () => {
    const { largeLength } = FIXTURES.base64url
    expect(fromBase64Url(toBase64Url(sampleBytes(largeLength)))).toEqual(sampleBytes(largeLength))
  })

  it.each(FIXTURES.base64url.knownAnswers)(
    'encodes hex "$hex" as "$text" ($source)',
    ({ hex, text }) => {
      expect(toBase64Url(fromHex(hex))).toBe(text)
    },
  )

  it.each(FIXTURES.base64url.knownAnswers)(
    'decodes "$text" as hex "$hex" ($source)',
    ({ hex, text }) => {
      expect(toHex(fromBase64Url(text))).toBe(hex)
    },
  )

  it('decodes the empty string as zero bytes', () => {
    expect(fromBase64Url('')).toEqual(new Uint8Array())
  })

  it.each(FIXTURES.base64url.nonCanonicalTexts)('rejects non-canonical text %j', (text) => {
    expect(() => fromBase64Url(text)).toThrow(TamperedError)
  })

  it('round-trips arbitrary bytes (property)', () => {
    assert(
      property(uint8Array({ maxLength: FIXTURES.base64url.maxPropertyBytes }), (bytes) => {
        expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes)
      }),
    )
  })

  it(`encodes any bytes in the URL-safe alphabet only (${VectorSource.Rfc4648Section5Alphabet}) (property)`, () => {
    const { urlSafeText, maxPropertyBytes } = FIXTURES.base64url
    assert(
      property(uint8Array({ maxLength: maxPropertyBytes }), (bytes) => {
        expect(toBase64Url(bytes)).toMatch(urlSafeText)
      }),
    )
  })

  it('encodes any bytes exactly as Node Buffer does (property)', () => {
    assert(
      property(uint8Array({ maxLength: FIXTURES.base64url.maxPropertyBytes }), (bytes) => {
        expect(toBase64Url(bytes)).toBe(Buffer.from(bytes).toString('base64url'))
      }),
    )
  })

  it('accepts exactly the texts Node Buffer re-encodes to themselves, with its bytes (property)', () => {
    const { propertyTextUnits, maxPropertyTextLength, maxPropertyBytes } = FIXTURES.base64url
    const nearCanonicalText = string({
      unit: constantFrom(...propertyTextUnits),
      maxLength: maxPropertyTextLength,
    })
    const bufferCanonicalText = uint8Array({ maxLength: maxPropertyBytes }).map((bytes) =>
      Buffer.from(bytes).toString('base64url'),
    )
    assert(
      property(oneof(nearCanonicalText, bufferCanonicalText), (text) => {
        expect(decodeWithLacre(text)).toStrictEqual(decodeWithBuffer(text))
      }),
    )
  })
})
