import { Buffer } from 'node:buffer'
import { assert, property, uint8Array } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { fromHex, toHex } from './hex.utils.js'

describe('hex test helpers', () => {
  it.each(['0', 'zz', '0x01', '01 02'])('fromHex rejects %j', (hex) => {
    expect(() => fromHex(hex)).toThrow(RangeError)
  })

  it('write and read bytes as Node Buffer does (property)', () => {
    assert(
      property(uint8Array(), (bytes) => {
        const hex = Buffer.from(bytes).toString('hex')
        expect(toHex(bytes)).toBe(hex)
        expect(fromHex(hex)).toEqual(bytes)
      }),
    )
  })
})
