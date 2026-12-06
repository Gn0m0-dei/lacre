import {
  array,
  assert,
  constant,
  integer,
  maxSafeNat,
  nat,
  oneof,
  property,
  tuple,
  uint8Array,
} from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { idSet } from '#lacre/codecs/id-set.js'
import { VectorSource } from './fixtures.model.js'
import type { IdSetOutcome } from './fixtures.model.js'
import { fromHex, toHex, toHexByte } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const {
  codecId,
  reference,
  unsorted,
  sortedUnique,
  maxSafeId,
  maxSafeIdBytes,
  invalidVarintMessage,
} = FIXTURES.idSet

const sortedUniqueIds = (ids: readonly number[]) =>
  Array.from(new Set(ids)).toSorted((left, right) => left - right)

const referenceVarint = (value: bigint): number[] =>
  value < reference.base
    ? [Number(value)]
    : [
        Number(value % reference.base) | reference.continuationByte,
        ...referenceVarint(value / reference.base),
      ]

const referenceEncode = (ids: readonly number[]) => {
  const sorted = sortedUniqueIds(ids).map(BigInt)
  const previous = [-1n, ...sorted]
  const gaps = sorted.map((id, index) => id - (previous.at(index) ?? -1n) - 1n)
  return Uint8Array.from(gaps.flatMap(referenceVarint))
}

const referenceVarintValue = (group: number[]) =>
  group.reduceRight(
    (value, byte) => value * reference.base + BigInt(byte & reference.payloadMask),
    0n,
  )

const isCanonicalGroup = (group: number[]) => {
  const isTooLong = group.length > reference.maxBytes
  const isNonMinimal = group.length > 1 && group.at(-1) === reference.nonMinimalEnding
  return !isTooLong && !isNonMinimal
}

const referenceDecode = (payload: Uint8Array) => {
  const hex = toHex(payload)
  const groups = (hex.match(reference.varintHex) ?? []).map((group) => Array.from(fromHex(group)))
  const isTruncated = groups.flat().length !== payload.length
  const runningIds = groups
    .map(referenceVarintValue)
    .reduce<bigint[]>((ids, gap) => [...ids, (ids.at(-1) ?? -1n) + 1n + gap], [])
  const isAccepted =
    !isTruncated &&
    groups.every(isCanonicalGroup) &&
    runningIds.every((id) => id <= reference.maxId)
  const accepted: IdSetOutcome = { ids: runningIds.map(Number) }
  const rejected: IdSetOutcome = {}
  return isAccepted ? accepted : rejected
}

const decodeWithLacre = (payload: Uint8Array) => {
  try {
    const accepted: IdSetOutcome = { ids: idSet.decode(payload) }
    return accepted
  } catch (error) {
    if (error instanceof RangeError) {
      const rejected: IdSetOutcome = {}
      return rejected
    }
    throw error
  }
}

const isRejectedOrCanonical = (payload: Uint8Array) => {
  const { ids } = decodeWithLacre(payload)
  return ids == null || toHex(idSet.encode(ids)) === toHex(payload)
}

const anyId = oneof(
  maxSafeNat(),
  constant(Number.MAX_SAFE_INTEGER),
  nat({ max: FIXTURES.idSet.smallIdMax }),
  integer({
    min: Number.MAX_SAFE_INTEGER - FIXTURES.idSet.nearBoundarySpan,
    max: Number.MAX_SAFE_INTEGER,
  }),
)

const anyIds = array(anyId, { maxLength: FIXTURES.idSet.maxPropertyIds })

const canonicalPayload = anyIds.map(referenceEncode)

const canonicalPayloadWithSuffix = tuple(
  canonicalPayload,
  uint8Array({ maxLength: FIXTURES.idSet.maxPropertySuffixBytes }),
).map(([payload, suffix]) => Uint8Array.from([...payload, ...suffix]))

const canonicalPayloadWithNonMinimalVarint = tuple(
  canonicalPayload,
  nat({ max: reference.payloadMask }),
).map(([payload, low]) =>
  Uint8Array.from([...payload, low | reference.continuationByte, reference.nonMinimalEnding]),
)

const anyPayload = oneof(
  uint8Array({ maxLength: FIXTURES.idSet.maxPropertyPayloadBytes }),
  canonicalPayload,
  canonicalPayloadWithSuffix,
  canonicalPayloadWithNonMinimalVarint,
)

describe('idSet codec', () => {
  it(`uses codec id ${toHexByte(codecId.id)} (${codecId.source})`, () => {
    expect(idSet.id).toBe(codecId.id)
  })

  it.each(FIXTURES.idSet.knownAnswers)('encodes $ids as hex "$hex" ($source)', ({ ids, hex }) => {
    expect(toHex(idSet.encode(ids))).toBe(hex)
  })

  it.each(FIXTURES.idSet.knownAnswers)('decodes hex "$hex" as $ids ($source)', ({ ids, hex }) => {
    expect(idSet.decode(fromHex(hex))).toEqual(ids)
  })

  it(`sorts and removes duplicates: ${JSON.stringify(unsorted)} decodes as ${JSON.stringify(sortedUnique)} (${VectorSource.PayloadCodecsSpec})`, () => {
    expect(idSet.decode(idSet.encode(unsorted))).toEqual(sortedUnique)
  })

  it(`encodes the empty set as an empty payload (${VectorSource.PayloadCodecsSpec})`, () => {
    expect(idSet.encode([]).length).toBe(0)
  })

  it(`decodes an empty payload as the empty set (${VectorSource.PayloadCodecsSpec})`, () => {
    expect(idSet.decode(new Uint8Array())).toEqual([])
  })

  it(`encodes the largest safe id ${String(maxSafeId)} in ${String(maxSafeIdBytes)} bytes (${VectorSource.Leb128ByHand})`, () => {
    expect(idSet.encode([maxSafeId]).length).toBe(maxSafeIdBytes)
  })

  it(`round-trips the largest safe id ${String(maxSafeId)} (${VectorSource.PayloadCodecsSpec})`, () => {
    expect(idSet.decode(idSet.encode([maxSafeId]))).toEqual([maxSafeId])
  })

  it('round-trips ids across varint size boundaries', () => {
    const { sizeBoundaryIds } = FIXTURES.idSet
    expect(idSet.decode(idSet.encode(sizeBoundaryIds))).toEqual(sizeBoundaryIds)
  })

  it.each(FIXTURES.idSet.invalidIds)('rejects id %s with a RangeError', (id) => {
    expect(() => idSet.encode([id])).toThrow(RangeError)
  })

  it.each(FIXTURES.idSet.sparseIdLists)(
    'rejects the sparse id list $label with a RangeError',
    ({ ids }) => {
      expect(() => idSet.encode(ids)).toThrow(RangeError)
    },
  )

  it.each(FIXTURES.idSet.nonCanonicalPayloads)('rejects $label ($source)', ({ hex }) => {
    expect(() => idSet.decode(fromHex(hex))).toThrow(RangeError)
  })

  it.each(FIXTURES.idSet.invalidVarintPayloads)(
    `rejects $label as "${invalidVarintMessage}" ($source)`,
    ({ hex }) => {
      expect(() => idSet.decode(fromHex(hex))).toThrow(new RangeError(invalidVarintMessage))
    },
  )

  it('encodes every id list as a reference LEB128 encoder does (property)', () => {
    assert(
      property(anyIds, (ids) => {
        expect(toHex(idSet.encode(ids))).toBe(toHex(referenceEncode(ids)))
      }),
    )
  })

  it('decodes every encoded id list to its sorted unique ids (property)', () => {
    assert(
      property(anyIds, (ids) => {
        expect(idSet.decode(idSet.encode(ids))).toEqual(sortedUniqueIds(ids))
      }),
    )
  })

  it('accepts and rejects every payload as a reference LEB128 decoder does (property)', () => {
    assert(
      property(anyPayload, (payload) => {
        expect(decodeWithLacre(payload)).toStrictEqual(referenceDecode(payload))
      }),
    )
  })

  it('re-encodes every accepted payload to the same bytes (property)', () => {
    assert(
      property(anyPayload, (payload) => {
        expect(isRejectedOrCanonical(payload)).toBe(true)
      }),
    )
  })
})
