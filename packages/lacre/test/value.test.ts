import { isDeepStrictEqual } from 'node:util'
import {
  type Arbitrary,
  assert,
  constantFrom,
  dictionary,
  jsonValue,
  maxSafeInteger,
  nat,
  oneof,
  property,
  record,
  string,
  uint8Array,
  uuid,
} from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { concatBytes } from '#lacre/concat-bytes.js'
import type { SealableValue } from '#lacre/lacre.model.js'
import { decodeValues, MalformedContentError } from '#lacre/value-reader.js'
import { encodeValue } from '#lacre/value-writer.js'
import { fromHex, toHex } from './hex.utils.js'
import { foreignValueOf, readContentVectors, throughJson, valueOf } from './value.adapter.js'
import {
  changingValues,
  knownEncodings,
  longEncodings,
  malformedContents,
  MAX_LEVELS,
  nestedLists,
  refusedRanges,
  refusedTypes,
  UUID,
  UUID_BYTES,
} from './value.fixtures.js'
import type { ByteChange } from './value.model.js'

const contentVectors = readContentVectors()

const roundTrip = (value: SealableValue) => decodeValues(encodeValue(value))

const encodeAll = (values: readonly SealableValue[]) => concatBytes(...values.map(encodeValue))

const anyText = string({ unit: 'binary' })

const anyValue: Arbitrary<SealableValue> = oneof(
  jsonValue({ stringUnit: 'binary' }),
  dictionary(
    oneof(constantFrom('__proto__', 'constructor', 'toString', '0', '10', '9'), uuid(), anyText),
    oneof(jsonValue(), uuid(), maxSafeInteger(), anyText),
  ),
)

const anyByteChange: Arbitrary<ByteChange> = record({
  value: anyValue,
  position: nat(),
  byte: nat(255),
})

const changeByte = ({ value, position, byte }: ByteChange) => {
  const bytes = encodeValue(value)
  return bytes.with(position % bytes.length, byte)
}

const expectRefusedOrCanonical = (content: Uint8Array) => {
  try {
    expect(toHex(encodeAll(decodeValues(content)))).toBe(toHex(content))
  } catch (error) {
    if (!(error instanceof MalformedContentError)) {
      throw error
    }
  }
}

describe('encodeValue', () => {
  it.each(contentVectors)('writes the content of the vector $name', (vector) => {
    const { value, expiresAt = null, content } = vector
    expect(toHex(encodeAll([expiresAt, value]))).toBe(content)
  })

  it.each(knownEncodings)('writes $label', ({ value, hex }) => {
    expect(toHex(encodeValue(value))).toBe(hex)
  })

  it.each(longEncodings)('writes the head of $label', ({ value, head, length }) => {
    const bytes = encodeValue(value)
    expect(bytes).toHaveLength(length)
    expect(toHex(bytes.subarray(0, head.length / 2))).toBe(head)
  })

  it.each(refusedTypes)('refuses $label with a TypeError that says where', (refused) => {
    expect(() => encodeValue(valueOf(refused.script))).toThrow(new TypeError(refused.message))
  })

  it.each(refusedRanges)('refuses $label with a RangeError that says where', (refused) => {
    expect(() => encodeValue(valueOf(refused.script))).toThrow(new RangeError(refused.message))
  })

  it('accepts a number inside 64 lists', () => {
    const value = valueOf(nestedLists(MAX_LEVELS).replace('[]', '[1]'))
    expect(toHex(encodeValue(value))).toBe(`${'81'.repeat(MAX_LEVELS)}01`)
  })

  it.each(changingValues)('writes a content that opens for $label', ({ value, hex }) => {
    const bytes = encodeValue(value)
    expect(toHex(bytes)).toBe(hex)
    expect(decodeValues(bytes)).toHaveLength(1)
  })

  it('writes the same bytes whatever the order of the keys', () => {
    expect(encodeValue({ b: 1, a: { d: 2, c: 3 } })).toEqual(
      encodeValue({ a: { c: 3, d: 2 }, b: 1 }),
    )
  })

  it('accepts lists and objects of another realm, and objects without a prototype', () => {
    expect(toHex(encodeValue(foreignValueOf('{ a: [1] }')))).toBe('a161618101')
    expect(toHex(encodeValue(valueOf('Object.assign(Object.create(null), { a: 1 })')))).toBe(
      'a1616101',
    )
  })

  it('refuses a date of another realm', () => {
    expect(() => encodeValue(foreignValueOf('{ from: new Date(0) }'))).toThrow(TypeError)
  })

  it('takes 19 bytes for each UUID of a list', () => {
    const one = encodeValue([UUID])
    const two = encodeValue([UUID, UUID])
    expect(two.length - one.length).toBe(UUID_BYTES)
  })
})

describe('decodeValues', () => {
  it.each(contentVectors)('reads the content of the vector $name', (vector) => {
    const { value, expiresAt = null, content } = vector
    expect(isDeepStrictEqual(decodeValues(fromHex(content)), [expiresAt, throughJson(value)])).toBe(
      true,
    )
  })

  it('reads the content from a view that starts later in its buffer', () => {
    const content = fromHex('ffff1903e8fb3ff8000000000000').subarray(2)
    expect(decodeValues(content)).toEqual([1000, 1.5])
  })

  it.each(malformedContents)('refuses $label', ({ hex }) => {
    expect(() => decodeValues(fromHex(hex))).toThrow(MalformedContentError)
  })

  it('refuses every malformed content with the same failure', () => {
    const failures = malformedContents.map(({ hex }) => {
      try {
        return decodeValues(fromHex(hex))
      } catch (error) {
        return error
      }
    })
    expect(failures).toEqual(malformedContents.map(() => new MalformedContentError()))
  })

  it('returns bytes left over as more values', () => {
    expect(decodeValues(fromHex('f60300'))).toEqual([null, 3, 0])
  })

  it('refuses bytes left over that are not a value', () => {
    expect(() => decodeValues(fromHex('f603ff'))).toThrow(MalformedContentError)
  })

  it('reads no value from no bytes', () => {
    expect(decodeValues(new Uint8Array())).toEqual([])
  })

  it('reads __proto__ as a field like any other', () => {
    const [value] = decodeValues(fromHex('a1695f5f70726f746f5f5fa1616101'))
    expect(JSON.stringify(value)).toBe('{"__proto__":{"a":1}}')
    expect(Object.getPrototypeOf(value)).toBe(Object.prototype)
  })
})

describe('values in both directions', () => {
  it('come back equal (property)', () => {
    assert(
      property(anyValue, (value) => {
        expect(isDeepStrictEqual(roundTrip(value), [throughJson(value)])).toBe(true)
      }),
    )
  })

  it('come back without the fields that were undefined', () => {
    expect(roundTrip({ search: undefined, page: 1 })).toStrictEqual([{ page: 1 }])
  })

  it('are refused when cut at any byte (property)', () => {
    assert(
      property(anyValue, (value) => {
        const bytes = encodeValue(value)
        Array.from({ length: bytes.length - 1 }, (_entry, index) => index + 1).forEach((end) => {
          expect(() => decodeValues(bytes.subarray(0, end))).toThrow(MalformedContentError)
        })
      }),
    )
  })

  it('have one encoding: a changed byte is refused or is another value (property)', () => {
    assert(
      property(anyByteChange, (change) => {
        expectRefusedOrCanonical(changeByte(change))
      }),
      { numRuns: 2000 },
    )
  })

  it('have one encoding: any bytes are refused or written back the same (property)', () => {
    assert(property(uint8Array({ maxLength: 12 }), expectRefusedOrCanonical), { numRuns: 5000 })
  })
})
