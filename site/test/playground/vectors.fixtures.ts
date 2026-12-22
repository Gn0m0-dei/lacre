import { readFileSync } from 'node:fs'
import type { JsonReader } from '#playground/playground.model.ts'
import type { NamedVector, VectorFile } from './playground.model.ts'

const json: JsonReader<VectorFile> = JSON

export const VECTORS = json.parse(
  readFileSync(new URL('../../../spec/vectors/v2.json', import.meta.url), 'utf8'),
)

const named = <Vector extends NamedVector>(vectors: readonly Vector[], name: string) => {
  const vector = vectors.find((candidate) => candidate.name === name)
  if (!vector) {
    throw new Error(`There is no vector called ${name}`)
  }
  return vector
}

export const positiveVector = (name: string) => named(VECTORS.positive, name)

export const negativeVector = (name: string) => named(VECTORS.negative, name)
