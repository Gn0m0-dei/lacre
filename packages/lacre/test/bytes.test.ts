import { assert, property, uint8Array } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { bytes } from '#lacre/codecs/bytes.js'
import type { ByteViewCase } from './fixtures.model.js'
import { fromHex, toHex, toHexByte } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const { codecId, knownAnswers, viewCases, maxPropertyBytes, maxPropertyMarginBytes } =
  FIXTURES.bytes

const anyMargin = uint8Array({ maxLength: maxPropertyMarginBytes })

const anyContent = uint8Array({ maxLength: maxPropertyBytes })

const anyNonEmptyContent = uint8Array({ minLength: 1, maxLength: maxPropertyBytes })

const embedInLargerBuffer = (
  { allocate }: ByteViewCase,
  before: Uint8Array,
  content: Uint8Array,
  after: Uint8Array,
) =>
  allocate([...before, ...content, ...after]).subarray(
    before.length,
    before.length + content.length,
  )

const complementOf = (view: Uint8Array) => view.map((byte) => ~byte)

describe('bytes codec', () => {
  it(`uses codec id ${toHexByte(codecId.id)} (${codecId.source})`, () => {
    expect(bytes.id).toBe(codecId.id)
  })

  it.each(knownAnswers)('encodes hex "$hex" as the same payload ($source)', ({ hex }) => {
    expect(toHex(bytes.encode(fromHex(hex)))).toBe(hex)
  })

  it.each(knownAnswers)('decodes the payload hex "$hex" as the same bytes ($source)', ({ hex }) => {
    expect(toHex(bytes.decode(fromHex(hex)))).toBe(hex)
  })

  it.each(knownAnswers)('round-trips hex "$hex" unchanged ($source)', ({ hex }) => {
    expect(toHex(bytes.decode(bytes.encode(fromHex(hex))))).toBe(hex)
  })

  it.each(viewCases)(
    'encodes any $label, inside a larger buffer or not, as exactly its bytes (property)',
    (viewCase) => {
      assert(
        property(anyMargin, anyContent, anyMargin, (before, content, after) => {
          const value = embedInLargerBuffer(viewCase, before, content, after)
          expect(toHex(bytes.encode(value))).toBe(toHex(content))
        }),
      )
    },
  )

  it.each(viewCases)(
    'decodes any $label, inside a larger buffer or not, as exactly its bytes (property)',
    (viewCase) => {
      assert(
        property(anyMargin, anyContent, anyMargin, (before, content, after) => {
          const payload = embedInLargerBuffer(viewCase, before, content, after)
          expect(toHex(bytes.decode(payload))).toBe(toHex(content))
        }),
      )
    },
  )

  it.each(viewCases)('encodes any $label into a buffer of its own (property)', (viewCase) => {
    assert(
      property(anyMargin, anyContent, anyMargin, (before, content, after) => {
        const value = embedInLargerBuffer(viewCase, before, content, after)
        expect(bytes.encode(value).buffer).not.toBe(value.buffer)
      }),
    )
  })

  it.each(viewCases)('decodes any $label into a buffer of its own (property)', (viewCase) => {
    assert(
      property(anyMargin, anyContent, anyMargin, (before, content, after) => {
        const payload = embedInLargerBuffer(viewCase, before, content, after)
        expect(bytes.decode(payload).buffer).not.toBe(payload.buffer)
      }),
    )
  })

  it.each(viewCases)(
    'keeps the encoded bytes when the input $label is overwritten after encode (property)',
    (viewCase) => {
      assert(
        property(anyMargin, anyNonEmptyContent, anyMargin, (before, content, after) => {
          const value = embedInLargerBuffer(viewCase, before, content, after)
          const encoded = bytes.encode(value)
          value.set(complementOf(value))
          expect(toHex(encoded)).toBe(toHex(content))
        }),
      )
    },
  )

  it.each(viewCases)(
    'keeps the decoded bytes when the payload $label is overwritten after decode (property)',
    (viewCase) => {
      assert(
        property(anyMargin, anyNonEmptyContent, anyMargin, (before, content, after) => {
          const payload = embedInLargerBuffer(viewCase, before, content, after)
          const decoded = bytes.decode(payload)
          payload.set(complementOf(payload))
          expect(toHex(decoded)).toBe(toHex(content))
        }),
      )
    },
  )
})
