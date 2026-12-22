import { VALUE_TEXT } from './fields.config.ts'
import type { JsonReader } from './playground.model.ts'

const nameReader: JsonReader<string> = JSON

export const repeatedNamesIn = (json: string): readonly string[] => {
  const openObjects: Set<string>[] = []
  return Array.from(json.matchAll(VALUE_TEXT.nameOrBrace)).flatMap(([token, writtenName]) => {
    if (token === VALUE_TEXT.objectStart) {
      openObjects.push(new Set())
      return []
    }
    if (token === VALUE_TEXT.objectEnd) {
      openObjects.pop()
      return []
    }
    const names = openObjects.at(-1)
    if (!writtenName || !names) {
      return []
    }
    const name = nameReader.parse(writtenName)
    const isRepeated = names.has(name)
    names.add(name)
    return isRepeated ? [name] : []
  })
}
