import { EXAMPLE_MESSAGES, LANGUAGES } from '#config/languages.ts'
import { Language } from '#config/languages.model.ts'
import type { LanguageExample, MarkedRegion } from '#config/languages.model.ts'
import { regionsOf } from './regions.ts'

export const languageExampleFrom = (
  sources: ReadonlyMap<Language, ReadonlyMap<string, string>>,
  language: Language,
  id: string,
): LanguageExample => {
  const code = sources.get(language)?.get(id)
  if (code === undefined) {
    throw new Error(EXAMPLE_MESSAGES.missing(id, language))
  }
  return { code, language, ...LANGUAGES[language] }
}

export const examplesFrom = (
  sources: ReadonlyMap<Language, ReadonlyMap<string, string>>,
  id: string,
): readonly LanguageExample[] =>
  Object.values(Language).map((language) => languageExampleFrom(sources, language, id))

const withRegionsOf = (
  regions: ReadonlyMap<string, MarkedRegion>,
  [file, source]: readonly [string, string],
) =>
  [...regionsOf(source, file)].reduce((merged, [id, code]) => {
    const earlier = merged.get(id)
    if (earlier) {
      throw new Error(EXAMPLE_MESSAGES.twoFiles(id, earlier.file, file))
    }
    const region: MarkedRegion = { code, file }
    return new Map(merged).set(id, region)
  }, regions)

export const languageRegions = (
  files: Readonly<Record<string, string>>,
): ReadonlyMap<string, string> => {
  const empty: ReadonlyMap<string, MarkedRegion> = new Map()
  const regions = Object.entries(files).reduce(withRegionsOf, empty)
  return new Map([...regions].map(([id, { code }]) => [id, code]))
}
