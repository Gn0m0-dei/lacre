import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VECTORS } from './vectors.config.js'
import type { JsonReader, VectorFile } from './vectors.model.js'

export const readVectorText = () => readFileSync(VECTORS.fileUrl, VECTORS.encoding)

export const readVectorFile = () => {
  const json: JsonReader<VectorFile> = JSON
  return json.parse(readVectorText())
}

export const serializeVectorFile = (file: VectorFile) =>
  `${JSON.stringify(file, null, VECTORS.indentation)}${VECTORS.finalNewline}`

export const writeVectorFile = (file: VectorFile) => {
  mkdirSync(dirname(fileURLToPath(VECTORS.fileUrl)), { recursive: true })
  writeFileSync(VECTORS.fileUrl, serializeVectorFile(file))
}
