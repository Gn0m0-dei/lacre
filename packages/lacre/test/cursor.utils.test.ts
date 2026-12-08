import { describe, expect, it } from 'vite-plus/test'
import { cursorCodec } from '#snippets/codec.js'
import { fromHex, toHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const { codecId, value, knownAnswer, roundTrips, invalidCursors, invalidPayloads } = FIXTURES.cursor

describe('the cursor codec of the documented example', () => {
  it(`has the first id of the application range (${codecId.source})`, () => {
    expect(cursorCodec.id).toBe(codecId.id)
  })

  it(`encodes a cursor as its position, big-endian, followed by its direction byte (${knownAnswer.source})`, () => {
    expect(toHex(cursorCodec.encode(value))).toBe(knownAnswer.hex)
  })

  it(`decodes the known bytes back to their cursor (${knownAnswer.source})`, () => {
    expect(cursorCodec.decode(fromHex(knownAnswer.hex))).toEqual(value)
  })

  it.each(roundTrips)('round-trips position $position with direction $direction', (cursor) => {
    expect(cursorCodec.decode(cursorCodec.encode(cursor))).toEqual(cursor)
  })

  it.each(invalidCursors)(
    `refuses to encode $label with a ${RangeError.name}, instead of writing bytes that do not hold it ($source)`,
    ({ cursor }) => {
      expect(() => cursorCodec.encode(cursor)).toThrow(RangeError)
    },
  )

  it.each(invalidPayloads)(
    `refuses to decode $label with a ${RangeError.name} ($source)`,
    ({ hex }) => {
      expect(() => cursorCodec.decode(fromHex(hex))).toThrow(RangeError)
    },
  )
})
