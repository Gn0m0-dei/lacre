import { Buffer } from 'node:buffer'
import { assert, nat, property, uint8Array } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { fromHex, toHex, toHexByte } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

describe('hex test helpers', () => {
  it.each(FIXTURES.hex.invalidTexts)('fromHex rejects %j with a RangeError', (hex) => {
    expect(() => fromHex(hex)).toThrow(RangeError)
  })

  it('round-trips arbitrary bytes through toHex and fromHex (property)', () => {
    assert(
      property(uint8Array({ maxLength: FIXTURES.hex.maxPropertyBytes }), (bytes) => {
        expect(fromHex(toHex(bytes))).toEqual(bytes)
      }),
    )
  })

  it.each(FIXTURES.hex.invalidBytes)('toHexByte rejects %s with a RangeError', (byte) => {
    expect(() => toHexByte(byte)).toThrow(RangeError)
  })

  it('toHexByte writes every byte as 0x and two lowercase hex digits, as Node Buffer does (property)', () => {
    assert(
      property(nat({ max: FIXTURES.hex.maxByte }), (byte) => {
        expect(toHexByte(byte)).toBe(`0x${Buffer.of(byte).toString('hex')}`)
      }),
    )
  })
})
