import { Buffer } from 'node:buffer'
import { assert, constantFrom, oneof, property, string, uint8Array } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { fromBase64Url, toBase64Url } from '#lacre/base64url.js'
import { InvalidTokenError } from '#lacre/errors.js'

const looseText = string({
  unit: oneof(constantFrom('A', 'Q', 'g', 'z', '9', '-', '_'), constantFrom('=', '+', '/', '\n')),
  maxLength: 9,
})

const isCanonicalForBuffer = (text: string) =>
  Buffer.from(text, 'base64url').toString('base64url') === text

const accepts = (text: string) => {
  try {
    return Buffer.from(fromBase64Url(text)).equals(Buffer.from(text, 'base64url'))
  } catch (error) {
    if (error instanceof InvalidTokenError) {
      return false
    }
    throw error
  }
}

describe('base64url', () => {
  it('writes what Node Buffer writes, and reads it back (property)', () => {
    assert(
      property(uint8Array(), (bytes) => {
        const text = toBase64Url(bytes)
        expect(text).toBe(Buffer.from(bytes).toString('base64url'))
        expect(fromBase64Url(text)).toEqual(bytes)
      }),
    )
  })

  it('reads only the text that Node Buffer would write (property)', () => {
    assert(
      property(looseText, (text) => {
        expect(accepts(text)).toBe(isCanonicalForBuffer(text))
      }),
      { numRuns: 5000 },
    )
  })

  it.each(['A', 'AAAAA', 'AB', 'AAB', 'AA==', 'A+AA', 'A/AA', 'AA\n', ' AA', 'ñA'])(
    'refuses %j',
    (text) => {
      expect(() => fromBase64Url(text)).toThrow(InvalidTokenError)
    },
  )
})
