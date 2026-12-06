import {
  array,
  assert,
  boolean,
  constant,
  constantFrom,
  integer,
  nat,
  oneof,
  property,
  tuple,
  uint8Array,
} from 'fast-check'
import type { Arbitrary } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { concatBytes } from '#lacre/concat-bytes.js'
import { LacreError, TamperedError, VersionError } from '#lacre/errors.js'
import { packHeader, parseHeader, wireMode } from '#lacre/format.js'
import { Mode } from '#lacre/lacre.model.js'
import type { Header, LacreErrorName, ParsedHeader } from '#lacre/lacre.model.js'
import { HeaderOutcomeKind, VectorSource } from './fixtures.model.js'
import type {
  AcceptedHeaderOutcome,
  HeaderBits,
  HeaderParser,
  LengthFor,
  ModeBitsFor,
  RejectedHeaderOutcome,
  TokenCase,
} from './fixtures.model.js'
import { fromHex, toHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const {
  reference,
  keyIdBoundaries,
  codecIdBoundaries,
  expiryBoundaries,
  otherVersionBoundaries,
  everyFirstByte,
  longTokenLength,
  maxPropertyExtraBytes,
  maxPropertyMarginBytes,
  maxPropertyParts,
  maxPropertyPartBytes,
  nonEmptyTokenWeight,
  emptyTokenWeight,
} = FIXTURES.format

const modes = Object.values(Mode)

const withBody = (headerHex: string, bodyLength: number) =>
  Uint8Array.from([...fromHex(headerHex), ...new Uint8Array(bodyLength)])

const parsedHeaderOf = (header: Header, length: number) => {
  const parsed: ParsedHeader = { ...header, length }
  return parsed
}

const toTokenCase = (mode: Mode, token: Uint8Array) => {
  const tokenCase: TokenCase = { mode, token }
  return tokenCase
}

const toHeaderBits = (version: number, modeBits: number, expires: boolean, padded: boolean) => {
  const bits: HeaderBits = { version, modeBits, expires, padded }
  return bits
}

const hexOf = (value: number, width: number) => value.toString(reference.radix).padStart(width, '0')

const referenceFirstByte = ({ version, modeBits, expires, padded }: HeaderBits) =>
  version * reference.versionWeight +
  modeBits * reference.modeWeight +
  (expires ? reference.expiresWeight : 0) +
  (padded ? reference.paddedWeight : 0)

const referenceHeaderLength = (expires: boolean) =>
  reference.baseHeaderLength + (expires ? reference.expiryLength : 0)

const referenceMinBodyLength = (mode: Mode) => reference.nonceLengths[mode] + reference.tagLength

const referenceMinLength = (expires: boolean, mode: Mode) =>
  referenceHeaderLength(expires) + referenceMinBodyLength(mode)

const referencePackHex = (header: Header) => {
  const bits = toHeaderBits(
    reference.version,
    reference.wireModes[header.mode],
    header.expiresAt != null,
    header.padded,
  )
  const bytesHex = [referenceFirstByte(bits), header.keyId, header.codecId]
    .map((byte) => hexOf(byte, reference.byteHexWidth))
    .join('')
  const expiryHex =
    header.expiresAt == null ? '' : hexOf(header.expiresAt, reference.expiryHexWidth)
  return `${bytesHex}${expiryHex}`
}

const hexByteAt = (hex: string, index: number) =>
  Number.parseInt(
    hex.slice(index * reference.byteHexWidth, (index + 1) * reference.byteHexWidth),
    reference.radix,
  )

const referenceExpiryOf = (hex: string) =>
  Number.parseInt(
    hex.slice(
      reference.baseHeaderLength * reference.byteHexWidth,
      reference.baseHeaderLength * reference.byteHexWidth + reference.expiryHexWidth,
    ),
    reference.radix,
  )

const referenceBitsOf = (first: number) =>
  toHeaderBits(
    Math.floor(first / reference.versionWeight),
    Math.floor((first % reference.versionWeight) / reference.modeWeight),
    Math.floor((first % reference.modeWeight) / reference.expiresWeight) === 1,
    first % reference.expiresWeight === reference.paddedWeight,
  )

const referenceHeaderOf = (hex: string, { expires, padded }: HeaderBits, mode: Mode) => {
  const header: ParsedHeader = {
    mode,
    keyId: hexByteAt(hex, 1),
    codecId: hexByteAt(hex, 2),
    padded,
    length: referenceHeaderLength(expires),
    ...(expires ? { expiresAt: referenceExpiryOf(hex) } : {}),
  }
  return header
}

const acceptedOutcome = (header: ParsedHeader) => {
  const accepted: AcceptedHeaderOutcome = { kind: HeaderOutcomeKind.Accepted, header }
  return accepted
}

const rejectedOutcome = (rejection: `${LacreErrorName}`) => {
  const rejected: RejectedHeaderOutcome = { kind: HeaderOutcomeKind.Rejected, rejection }
  return rejected
}

const referenceParse: HeaderParser = ({ mode, token }) => {
  if (!token.length) {
    return rejectedOutcome(reference.tamperedRejection)
  }
  const hex = toHex(token)
  const bits = referenceBitsOf(hexByteAt(hex, 0))
  if (bits.version !== reference.version) {
    return rejectedOutcome(reference.versionRejection)
  }
  if (bits.modeBits !== reference.wireModes[mode]) {
    return rejectedOutcome(reference.tamperedRejection)
  }
  if (token.length < referenceMinLength(bits.expires, mode)) {
    return rejectedOutcome(reference.tamperedRejection)
  }
  return acceptedOutcome(referenceHeaderOf(hex, bits, mode))
}

const parseWithLacre: HeaderParser = ({ mode, token }) => {
  try {
    return acceptedOutcome(parseHeader(token, mode))
  } catch (error) {
    if (error instanceof LacreError) {
      return rejectedOutcome(error.name)
    }
    throw error
  }
}

const firstByteCases = (mode: Mode) =>
  everyFirstByte.map((first) =>
    toTokenCase(mode, Uint8Array.from([first, ...new Uint8Array(longTokenLength - 1)])),
  )

const anyMode = constantFrom(...modes)

const anyByteWith = (boundaries: readonly number[]) =>
  oneof(nat({ max: reference.maxByte }), constantFrom(...boundaries))

const anyExpiry = oneof(nat({ max: reference.maxExpiry }), constantFrom(...expiryBoundaries))

const anyHeader = tuple(
  anyMode,
  anyByteWith(keyIdBoundaries),
  anyByteWith(codecIdBoundaries),
  boolean(),
  boolean(),
  anyExpiry,
).map(([mode, keyId, codecId, padded, hasExpiry, expiresAt]) => {
  const header: Header = { mode, keyId, codecId, padded, ...(hasExpiry ? { expiresAt } : {}) }
  return header
})

const anyMargin = uint8Array({ maxLength: maxPropertyMarginBytes })

const embedInLargerBuffer = (before: Uint8Array, content: Uint8Array, after: Uint8Array) =>
  Uint8Array.from([...before, ...content, ...after]).subarray(
    before.length,
    before.length + content.length,
  )

const anyViewOf = (content: Uint8Array) =>
  oneof(
    constant(content),
    tuple(anyMargin, anyMargin).map(([before, after]) =>
      embedInLargerBuffer(before, content, after),
    ),
  )

const anyPart = uint8Array({ maxLength: maxPropertyPartBytes }).chain(anyViewOf)

const anyParts = array(anyPart, { maxLength: maxPropertyParts })

const anyVersion = oneof(constant(reference.version), nat({ max: reference.maxVersion }))

const anyOtherVersion = oneof(
  constantFrom(...otherVersionBoundaries),
  nat({ max: reference.maxVersion }).filter((version) => version !== reference.version),
)

const anyModeBits = nat({ max: reference.maxModeBits })

const anyModeBitsAround: ModeBitsFor = (mode) =>
  oneof(constant(reference.wireModes[mode]), anyModeBits)

const expectedModeBits: ModeBitsFor = (mode) => constant(reference.wireModes[mode])

const otherModeBits: ModeBitsFor = (mode) =>
  anyModeBits.filter((modeBits) => modeBits !== reference.wireModes[mode])

const anyLengthAround: LengthFor = (minLength) =>
  oneof(
    constant(minLength - 1),
    constant(minLength),
    integer({ min: 1, max: minLength - 1 }),
    integer({ min: minLength, max: minLength + maxPropertyExtraBytes }),
  )

const anyShortLength: LengthFor = (minLength) =>
  oneof(constant(minLength - 1), integer({ min: 1, max: minLength - 1 }))

const anyLongEnoughLength: LengthFor = (minLength) =>
  oneof(constant(minLength), integer({ min: minLength, max: minLength + maxPropertyExtraBytes }))

const anyBodyFor = (mode: Mode) =>
  anyLongEnoughLength(referenceMinBodyLength(mode)).chain((length) =>
    uint8Array({ minLength: length, maxLength: length }),
  )

const anyHeaderWithBody = anyHeader.chain((header) =>
  tuple(constant(header), anyBodyFor(header.mode)),
)

const anyTokenOf = (bits: HeaderBits, length: number) =>
  uint8Array({ minLength: length - 1, maxLength: length - 1 }).chain((rest) =>
    anyViewOf(Uint8Array.from([referenceFirstByte(bits), ...rest])),
  )

const anyTokenCase = (version: Arbitrary<number>, modeBitsFor: ModeBitsFor, lengthFor: LengthFor) =>
  anyMode.chain((mode) =>
    tuple(version, modeBitsFor(mode), boolean(), boolean())
      .map(([versionBits, modeBits, expires, padded]) =>
        toHeaderBits(versionBits, modeBits, expires, padded),
      )
      .chain((bits) =>
        lengthFor(referenceMinLength(bits.expires, mode)).chain((length) =>
          anyTokenOf(bits, length).map((token) => toTokenCase(mode, token)),
        ),
      ),
  )

const anyEmptyTokenCase = anyMode.map((mode) => toTokenCase(mode, new Uint8Array()))

const anyOtherVersionTokenCase = anyTokenCase(anyOtherVersion, anyModeBitsAround, anyLengthAround)

const anyOtherModeTokenCase = anyTokenCase(
  constant(reference.version),
  otherModeBits,
  anyLengthAround,
)

const anyShortTokenCase = anyTokenCase(
  constant(reference.version),
  expectedModeBits,
  anyShortLength,
)

const anyLongEnoughTokenCase = anyTokenCase(
  constant(reference.version),
  expectedModeBits,
  anyLongEnoughLength,
)

const anyTokenCaseAtAll = oneof(
  {
    arbitrary: anyTokenCase(anyVersion, anyModeBitsAround, anyLengthAround),
    weight: nonEmptyTokenWeight,
  },
  { arbitrary: anyEmptyTokenCase, weight: emptyTokenWeight },
)

describe('header format', () => {
  it.each(modes)(`maps %s to its wire mode (${VectorSource.TokenEnvelopeSpec})`, (mode) => {
    expect(wireMode(mode)).toBe(reference.wireModes[mode])
  })

  it.each(FIXTURES.format.knownAnswers)(
    'packs $label as hex "$hex" ($source)',
    ({ header, hex }) => {
      expect(toHex(packHeader(header))).toBe(hex)
    },
  )

  it.each(FIXTURES.format.knownAnswers)(
    'parses hex "$hex" followed by the minimum body of its mode as $label ($source)',
    ({ header, length, hex }) => {
      expect(
        parseHeader(withBody(hex, referenceMinBodyLength(header.mode)), header.mode),
      ).toStrictEqual(parsedHeaderOf(header, length))
    },
  )

  it.each(FIXTURES.format.versionRejections)(
    `rejects $label with ${VersionError.name} ($source)`,
    ({ headerHex, bodyLength, mode }) => {
      expect(() => parseHeader(withBody(headerHex, bodyLength), mode)).toThrow(VersionError)
    },
  )

  it.each(FIXTURES.format.headerRejections)(
    `rejects $label with ${TamperedError.name} ($source)`,
    ({ headerHex, bodyLength, mode }) => {
      expect(() => parseHeader(withBody(headerHex, bodyLength), mode)).toThrow(TamperedError)
    },
  )

  it.each(FIXTURES.format.concatKnownAnswers)(
    'concatenates hex $partsHex in order as hex "$hex" ($source)',
    ({ partsHex, hex }) => {
      expect(toHex(concatBytes(...partsHex.map((partHex) => fromHex(partHex))))).toBe(hex)
    },
  )

  it.each(modes)(
    'classifies every first byte as a reference parser does when %s is expected',
    (mode) => {
      expect(firstByteCases(mode).map(parseWithLacre)).toStrictEqual(
        firstByteCases(mode).map(referenceParse),
      )
    },
  )

  it('packs any header as a reference packer does (property)', () => {
    assert(
      property(anyHeader, (header) => {
        expect(toHex(packHeader(header))).toBe(referencePackHex(header))
      }),
    )
  })

  it('parses any packed header followed by at least the minimum body of its mode back to the header (property)', () => {
    assert(
      property(anyHeaderWithBody, ([header, body]) => {
        expect(
          parseHeader(Uint8Array.from([...packHeader(header), ...body]), header.mode),
        ).toStrictEqual(parsedHeaderOf(header, referenceHeaderLength(header.expiresAt != null)))
      }),
    )
  })

  it(`rejects any token whose version nibble is not ${String(reference.version)} with ${VersionError.name}, whatever its mode bits, flags and length (property)`, () => {
    assert(
      property(anyOtherVersionTokenCase, ({ mode, token }) => {
        expect(() => parseHeader(token, mode)).toThrow(VersionError)
      }),
    )
  })

  it(`rejects any version ${String(reference.version)} token whose mode bits are not the expected mode, reserved modes included, with ${TamperedError.name}, whatever its length (property)`, () => {
    assert(
      property(anyOtherModeTokenCase, ({ mode, token }) => {
        expect(() => parseHeader(token, mode)).toThrow(TamperedError)
      }),
    )
  })

  it(`rejects any version ${String(reference.version)} token of the expected mode shorter than its header, nonce and tag with ${TamperedError.name} (property)`, () => {
    assert(
      property(anyShortTokenCase, ({ mode, token }) => {
        expect(() => parseHeader(token, mode)).toThrow(TamperedError)
      }),
    )
  })

  it(`parses any version ${String(reference.version)} token of the expected mode at or above its minimum length as a reference parser does (property)`, () => {
    assert(
      property(anyLongEnoughTokenCase, (tokenCase) => {
        expect(parseWithLacre(tokenCase)).toStrictEqual(referenceParse(tokenCase))
      }),
    )
  })

  it('accepts and rejects any token, empty or a view into a larger buffer, as a reference parser does (property)', () => {
    assert(
      property(anyTokenCaseAtAll, (tokenCase) => {
        expect(parseWithLacre(tokenCase)).toStrictEqual(referenceParse(tokenCase))
      }),
    )
  })

  it('concatenates any byte arrays, views included, as their hex joined in order (property)', () => {
    assert(
      property(anyParts, (parts) => {
        expect(toHex(concatBytes(...parts))).toBe(parts.map(toHex).join(''))
      }),
    )
  })
})
