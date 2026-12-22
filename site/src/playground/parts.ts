import { byteLengthOf } from './facts.ts'
import { TOKEN_LAYOUT } from './parts.config.ts'
import { PartKind, type PartStart, type TokenPart } from './playground.model.ts'

const { bitsPerByte, bitsPerCharacter, randomOffset, dataOffset, sealLength } = TOKEN_LAYOUT

const firstCharacterOf = (byteOffset: number) =>
  Math.ceil((byteOffset * bitsPerByte) / bitsPerCharacter)

const partStartsOf = (characters: number): readonly PartStart[] => {
  const sealOffset = Math.max(dataOffset, byteLengthOf(characters) - sealLength)
  return [
    { kind: PartKind.Version, start: 0 },
    { kind: PartKind.Random, start: firstCharacterOf(randomOffset) },
    { kind: PartKind.Data, start: firstCharacterOf(dataOffset) },
    { kind: PartKind.Seal, start: firstCharacterOf(sealOffset) },
  ]
}

export const partsOf = (token: string): readonly TokenPart[] => {
  const characters = Array.from(token)
  return partStartsOf(characters.length)
    .map(({ kind, start }, index, starts) => ({
      kind,
      text: characters.slice(start, starts[index + 1]?.start).join(''),
    }))
    .filter(({ text }) => text)
}
