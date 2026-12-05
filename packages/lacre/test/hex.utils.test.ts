import { assert, property, uint8Array } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { fromHex, toHex } from './hex.utils.js'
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
})
