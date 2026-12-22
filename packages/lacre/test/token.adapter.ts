import { readFileSync } from 'node:fs'
import { runInThisContext } from 'node:vm'
import { createLacre } from '#lacre/lacre.js'
import type { Lacre, SealOptions } from '#lacre/lacre.model.js'
import { deriveMainKey } from '#lacre/passphrase.js'
import type { ScriptRealm, VectorFile } from './token.model.js'
import type { JsonReader } from './value.model.js'

const VECTOR_FILE_URL = new URL('../../../spec/vectors/v2.json', import.meta.url)

const instances = new Map<string, Lacre>()

const mainKeys = new Map<string, Promise<CryptoKey>>()

export const readVectors = () => {
  const json: JsonReader<VectorFile> = JSON
  return json.parse(readFileSync(VECTOR_FILE_URL, 'utf8'))
}

export const lacreOf = (passphrase: string) => {
  const lacre = instances.get(passphrase) ?? createLacre({ passphrase })
  instances.set(passphrase, lacre)
  return lacre
}

export const mainKeyOf = (passphrase: string) => {
  const mainKey = mainKeys.get(passphrase) ?? deriveMainKey(passphrase)
  mainKeys.set(passphrase, mainKey)
  return mainKey
}

export const textOf = (script: string) => {
  const realm: ScriptRealm<string> = { runInThisContext }
  return realm.runInThisContext(`(${script})`)
}

export const sealOptionsOf = (script: string) => {
  const realm: ScriptRealm<SealOptions> = { runInThisContext }
  return realm.runInThisContext(`(${script})`)
}
