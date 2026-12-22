import { describe, expect, it } from 'vite-plus/test'
import { partsOf } from '#playground/parts.ts'
import { PartKind } from '#playground/playground.model.ts'
import type { PartsCase } from './playground.model.ts'
import { VECTORS } from './vectors.fixtures.ts'

const BITS_PER_BYTE = 8

const BITS_PER_CHARACTER = 6

const repeated = (kind: PartKind, length: number) => Array.from({ length }, (): PartKind => kind)

const characterKindsOf = (token: string) => {
  const { length } = Buffer.from(token, 'base64url')
  return [
    ...repeated(PartKind.Version, 1),
    ...repeated(PartKind.Random, 16),
    ...repeated(PartKind.Data, length - 33),
    ...repeated(PartKind.Seal, 16),
  ]
    .flatMap((kind) => repeated(kind, BITS_PER_BYTE))
    .filter((_, bit) => bit % BITS_PER_CHARACTER === 0)
}

const PARTS_CASES: readonly PartsCase[] = [
  { title: 'no text', token: '', parts: [] },
  {
    title: 'one character',
    token: 'I',
    parts: [{ kind: PartKind.Version, text: 'I' }],
  },
  {
    title: 'a text that ends in the random part',
    token: 'IAABAg',
    parts: [
      { kind: PartKind.Version, text: 'IA' },
      { kind: PartKind.Random, text: 'ABAg' },
    ],
  },
  {
    title: 'a text with room for the seal only',
    token: `IA${'r'.repeat(21)}${'s'.repeat(10)}`,
    parts: [
      { kind: PartKind.Version, text: 'IA' },
      { kind: PartKind.Random, text: 'r'.repeat(21) },
      { kind: PartKind.Seal, text: 's'.repeat(10) },
    ],
  },
  {
    title: 'a text that is no token, without breaking an emoji',
    token: 'a🔑b',
    parts: [
      { kind: PartKind.Version, text: 'a🔑' },
      { kind: PartKind.Random, text: 'b' },
    ],
  },
]

describe('partsOf', () => {
  it.each(VECTORS.positive)(
    'gives each character of $name to the part of its first bit',
    (vector) => {
      expect(
        partsOf(vector.token).flatMap(({ kind, text }) => Array.from(text, () => kind)),
      ).toStrictEqual(characterKindsOf(vector.token))
    },
  )

  it.each([...VECTORS.positive, ...VECTORS.negative])(
    'loses no character of $name, which may not even open',
    ({ token }) => {
      expect(
        partsOf(token)
          .map(({ text }) => text)
          .join(''),
      ).toBe(token)
    },
  )

  it.each(PARTS_CASES)('cuts $title', ({ token, parts }) => {
    expect(partsOf(token)).toStrictEqual(parts)
  })
})
