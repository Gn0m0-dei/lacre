import { Buffer } from 'node:buffer'
import {
  assert,
  asyncProperty,
  constant,
  constantFrom,
  integer,
  nat,
  oneof,
  statistics,
  tuple,
} from 'fast-check'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { bytes } from '#lacre/codecs/bytes.js'
import { decode, decodeToken, encode, encodeToken } from '#lacre/envelope.js'
import { ExpiredError, TamperedError, UnknownCodecError } from '#lacre/errors.js'
import { Mode } from '#lacre/lacre.model.js'
import { ExpiryBoundary, VectorSource } from './fixtures.model.js'
import type {
  ExpiryBoundaryCheck,
  ExpiryPropertyCase,
  MutableDecodeOptions,
} from './fixtures.model.js'
import { toHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import { setUint32, tokenBytes } from './tokens.utils.js'

const { context } = FIXTURES

const { ids, favorites, favoritesDecoding, favoritesEntry } = FIXTURES.envelope

const {
  lifetime,
  expiredAfter,
  farFuture,
  expiring,
  expiringDecode,
  expiryField,
  coveredByTolerance,
  systemClock,
  reference,
  shortestLifetime,
  toleranceBoundaries,
  decodeOffsetBoundaries,
  maxPropertyTolerance,
  maxPropertyDecodeOffset,
  propertyRuns,
} = FIXTURES.expiry

const keylessKeyring = FIXTURES.keyring.keyless

const headerReference = FIXTURES.format.reference

const modes = Object.values(Mode)

const boundaries = Object.values(ExpiryBoundary)

const expiringHeaderLength = headerReference.baseHeaderLength + headerReference.expiryLength

const expiryOffset = headerReference.baseHeaderLength

const issueExpiring = () => encodeToken(ids, expiring, context)

const afterIssue = (seconds: number) => context.now + seconds

const expiringHeaderHex = (token: string) =>
  toHex(tokenBytes(token).subarray(0, expiringHeaderLength))

const referenceFirstByte = (mode: Mode) =>
  headerReference.version * headerReference.versionWeight +
  headerReference.wireModes[mode] * headerReference.modeWeight +
  headerReference.expiresWeight

const referenceExpiryBytes = (expiresAt: number) => {
  const expiry = Buffer.alloc(headerReference.expiryLength)
  expiry.writeUInt32BE(expiresAt)
  return expiry
}

const referenceHeaderHex = ({ mode, issuedAt, lifetime: expiresIn }: ExpiryPropertyCase) =>
  toHex(
    Buffer.concat([
      Buffer.of(referenceFirstByte(mode), favoritesEntry.keyId, FIXTURES.idSet.codecId.id),
      referenceExpiryBytes(issuedAt + expiresIn),
    ]),
  )

const referenceLimit = ({ issuedAt, lifetime: expiresIn, clockTolerance }: ExpiryPropertyCase) =>
  issuedAt + expiresIn + clockTolerance

const referenceAccepts = (expiryCase: ExpiryPropertyCase) =>
  expiryCase.decodedAt <= referenceLimit(expiryCase)

const boundaryChecks: Readonly<Record<ExpiryBoundary, ExpiryBoundaryCheck>> = {
  [ExpiryBoundary.DecodedAtLimit]: (expiryCase) =>
    expiryCase.decodedAt === referenceLimit(expiryCase),
  [ExpiryBoundary.DecodedOneSecondLate]: (expiryCase) =>
    expiryCase.decodedAt === referenceLimit(expiryCase) + reference.oneSecond,
  [ExpiryBoundary.ExpiryAtMaximum]: ({ issuedAt, lifetime: expiresIn }) =>
    issuedAt + expiresIn === headerReference.maxExpiry,
  [ExpiryBoundary.ZeroTolerance]: ({ clockTolerance }) => clockTolerance === reference.noTolerance,
}

const issueCase = (expiryCase: ExpiryPropertyCase) =>
  encodeToken(
    ids,
    { ...favorites, mode: expiryCase.mode, expiresIn: expiryCase.lifetime },
    { ...context, now: expiryCase.issuedAt },
  )

const decodesAt = async (expiryCase: ExpiryPropertyCase) => {
  const token = await issueCase(expiryCase)
  const { mode, clockTolerance, decodedAt } = expiryCase
  try {
    await decodeToken(token, { ...favoritesDecoding, mode, clockTolerance }, decodedAt)
    return true
  } catch (error) {
    if (error instanceof ExpiredError) {
      return false
    }
    throw error
  }
}

const anyMode = constantFrom(...modes)

const anyExpiry = oneof(
  constantFrom(shortestLifetime, headerReference.maxExpiry),
  integer({ min: shortestLifetime, max: headerReference.maxExpiry }),
)

const anyIssue = anyExpiry.chain((expiresAt) =>
  tuple(constant(expiresAt), integer({ min: shortestLifetime, max: expiresAt })),
)

const anyTolerance = oneof(constantFrom(...toleranceBoundaries), nat({ max: maxPropertyTolerance }))

const anyDecodeOffset = oneof(
  constantFrom(...decodeOffsetBoundaries),
  integer({ min: -maxPropertyDecodeOffset, max: maxPropertyDecodeOffset }),
)

const anyExpiryCase = tuple(anyMode, anyIssue, anyTolerance, anyDecodeOffset).map(
  ([mode, [expiresAt, expiresIn], clockTolerance, decodeOffset]) => {
    const expiryCase: ExpiryPropertyCase = {
      mode,
      issuedAt: expiresAt - expiresIn,
      lifetime: expiresIn,
      clockTolerance,
      decodedAt: expiresAt + clockTolerance + decodeOffset,
    }
    return expiryCase
  },
)

const reachedBoundaries = (expiryCase: ExpiryPropertyCase) =>
  boundaries.filter((boundary) => boundaryChecks[boundary](expiryCase))

const statisticsCategory = (line: string) => line.replace(reference.statisticsSuffix, '')

const sampledBoundaries = () => {
  const lines: string[] = []
  statistics(anyExpiryCase, reachedBoundaries, {
    numRuns: propertyRuns,
    logger: (line) => {
      lines.push(line)
    },
  })
  return lines.map(statisticsCategory)
}

describe('expiry', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each(FIXTURES.expiry.headers)(
    'writes $headerHex as the header of a $mode token issued at second $now with expiresIn $expiresIn ($source)',
    async ({ mode, now, expiresIn, headerHex }) => {
      const token = await encodeToken(ids, { ...expiring, mode, expiresIn }, { ...context, now })
      expect(expiringHeaderHex(token)).toBe(headerHex)
    },
  )

  it(`is valid at its expiry second and reports that second as expiresAt (${expiringDecode.source})`, async () => {
    const token = await issueExpiring()
    expect(await decodeToken(token, favoritesDecoding, afterIssue(lifetime))).toEqual(
      expiringDecode.entry,
    )
  })

  it(`is expired ${String(expiredAfter)} seconds after issue under the default clock tolerance (${VectorSource.TokenEnvelopeSpec})`, async () => {
    const token = await issueExpiring()
    await expect(decodeToken(token, favoritesDecoding, afterIssue(expiredAfter))).rejects.toThrow(
      ExpiredError,
    )
  })

  it.each(FIXTURES.expiry.acceptedTolerances)(
    'is valid $overdue seconds past its expiry under a clock tolerance of $clockTolerance ($source)',
    async ({ overdue, clockTolerance }) => {
      const token = await issueExpiring()
      expect(
        await decodeToken(
          token,
          { ...favoritesDecoding, clockTolerance },
          afterIssue(lifetime + overdue),
        ),
      ).toEqual(expiringDecode.entry)
    },
  )

  it(`applies the clock tolerance it was called with when the caller changes it right after the call (${coveredByTolerance.source})`, async () => {
    const token = await issueExpiring()
    const options: MutableDecodeOptions = {
      ...favoritesDecoding,
      clockTolerance: coveredByTolerance.clockTolerance,
    }
    const pending = decodeToken(token, options, afterIssue(lifetime + coveredByTolerance.overdue))
    options.clockTolerance = reference.noTolerance
    expect(await pending).toEqual(expiringDecode.entry)
  })

  it.each(FIXTURES.expiry.rejectedTolerances)(
    `is expired $overdue seconds past its expiry under a clock tolerance of $clockTolerance: ${ExpiredError.name} ($source)`,
    async ({ overdue, clockTolerance }) => {
      const token = await issueExpiring()
      await expect(
        decodeToken(
          token,
          { ...favoritesDecoding, clockTolerance },
          afterIssue(lifetime + overdue),
        ),
      ).rejects.toThrow(ExpiredError)
    },
  )

  it.each(FIXTURES.expiry.forgedExpiries)(
    `rejects an expiry forged to second $expiresAt, decoded $decodedAfter seconds after issue, with ${TamperedError.name} ($source)`,
    async ({ expiresAt, decodedAfter }) => {
      const forged = setUint32(await issueExpiring(), expiryOffset, expiresAt)
      await expect(
        decodeToken(forged, favoritesDecoding, afterIssue(decodedAfter)),
      ).rejects.toThrow(TamperedError)
    },
  )

  it(`fails an expired token whose codec is not allowed with ${ExpiredError.name}, not ${UnknownCodecError.name} (${VectorSource.TokenEnvelopeSpec})`, async () => {
    const token = await issueExpiring()
    await expect(
      decodeToken(
        token,
        { ...favoritesDecoding, codecs: { raw: bytes } },
        afterIssue(expiredAfter),
      ),
    ).rejects.toThrow(ExpiredError)
  })

  it(`never expires a token without expiry, even at second ${String(farFuture)} (${VectorSource.TokenEnvelopeSpec})`, async () => {
    const token = await encodeToken(ids, favorites, context)
    expect(await decodeToken(token, favoritesDecoding, farFuture)).toEqual(favoritesEntry)
  })

  it(`reports no ${expiryField} for a token without expiry (${VectorSource.TokenEnvelopeSpec})`, async () => {
    const token = await encodeToken(ids, favorites, context)
    expect(await decodeToken(token, favoritesDecoding, context.now)).not.toHaveProperty(expiryField)
  })

  it.each(FIXTURES.expiry.invalidLifetimes)(
    `rejects expiresIn %s with a ${RangeError.name} before it resolves the key (${VectorSource.TokenEnvelopeSpec})`,
    async (expiresIn) => {
      await expect(
        encodeToken(ids, { ...expiring, expiresIn, keys: keylessKeyring }, context),
      ).rejects.toThrow(RangeError)
    },
  )

  it.each(FIXTURES.expiry.invalidIssueClocks)(
    `rejects an issue clock of $now seconds with expiresIn $expiresIn with a ${RangeError.name} before it resolves the key ($source)`,
    async ({ now, expiresIn }) => {
      await expect(
        encodeToken(ids, { ...expiring, expiresIn, keys: keylessKeyring }, { ...context, now }),
      ).rejects.toThrow(RangeError)
    },
  )

  it.each(FIXTURES.expiry.invalidTolerances)(
    `rejects clockTolerance $clockTolerance with a ${RangeError.name} before it resolves the key ($source)`,
    async ({ clockTolerance }) => {
      const token = await issueExpiring()
      await expect(
        decodeToken(
          token,
          { ...favoritesDecoding, keys: FIXTURES.keyring.revoked, clockTolerance },
          context.now,
        ),
      ).rejects.toThrow(RangeError)
    },
  )

  it(`writes the issue second of the system clock, rounded down, into the header on encode (${systemClock.source})`, async () => {
    vi.useFakeTimers()
    vi.setSystemTime(systemClock.lastIssueInstant)
    expect(expiringHeaderHex(await encode(ids, expiring))).toBe(systemClock.headerHex)
  })

  it(`reads the system clock when encode is called, not when it settles (${systemClock.source})`, async () => {
    vi.useFakeTimers()
    vi.setSystemTime(systemClock.lastIssueInstant)
    const pending = encode(ids, expiring)
    vi.setSystemTime(systemClock.firstExpiredInstant)
    expect(expiringHeaderHex(await pending)).toBe(systemClock.headerHex)
  })

  it(`accepts a token until the last millisecond of its expiry second by the system clock (${systemClock.source})`, async () => {
    const token = await issueExpiring()
    vi.useFakeTimers()
    vi.setSystemTime(systemClock.lastValidInstant)
    expect(await decode(token, favoritesDecoding)).toEqual(expiringDecode.entry)
  })

  it(`rejects a token from the first millisecond after its expiry second by the system clock with ${ExpiredError.name} (${systemClock.source})`, async () => {
    const token = await issueExpiring()
    vi.useFakeTimers()
    vi.setSystemTime(systemClock.firstExpiredInstant)
    await expect(decode(token, favoritesDecoding)).rejects.toThrow(ExpiredError)
  })

  it(`reads the system clock when decode is called, not when it settles (${systemClock.source})`, async () => {
    const token = await issueExpiring()
    vi.useFakeTimers()
    vi.setSystemTime(systemClock.lastValidInstant)
    const pending = decode(token, favoritesDecoding)
    vi.setSystemTime(systemClock.firstExpiredInstant)
    expect(await pending).toEqual(expiringDecode.entry)
  })

  it('writes any expiry into the header as Buffer.writeUInt32BE does, for any mode, issue time and lifetime (property)', async () => {
    await assert(
      asyncProperty(anyExpiryCase, async (expiryCase) => {
        expect(expiringHeaderHex(await issueCase(expiryCase))).toBe(referenceHeaderHex(expiryCase))
      }),
      { numRuns: propertyRuns },
    )
  })

  it('accepts a token exactly when it is decoded no later than its issue time plus lifetime plus clock tolerance, for any mode (property)', async () => {
    await assert(
      asyncProperty(anyExpiryCase, async (expiryCase) => {
        expect(await decodesAt(expiryCase)).toBe(referenceAccepts(expiryCase))
      }),
      { numRuns: propertyRuns },
    )
  })

  it.each(boundaries)(
    'generates property cases that reach the boundary "%s" (statistics)',
    (boundary) => {
      expect(sampledBoundaries()).toContain(boundary)
    },
  )
})
