import { readFileSync } from 'node:fs'
import { runInNewContext, runInThisContext } from 'node:vm'
import type { LacreValue, SealableValue } from '#lacre/lacre.model.js'
import type { ContentVectorFile, JsonReader, ValueRealm } from './value.model.js'

const VECTOR_FILE_URL = new URL('../../../spec/vectors/v2.json', import.meta.url)

const realm: ValueRealm = { runInNewContext, runInThisContext }

export const readContentVectors = () => {
  const json: JsonReader<ContentVectorFile> = JSON
  return json.parse(readFileSync(VECTOR_FILE_URL, 'utf8')).positive
}

export const throughJson = (value: SealableValue) => {
  const json: JsonReader<LacreValue> = JSON
  return json.parse(JSON.stringify(value))
}

export const valueOf = (script: string) => realm.runInThisContext(`(${script})`)

export const foreignValueOf = (script: string) => realm.runInNewContext(`(${script})`)
