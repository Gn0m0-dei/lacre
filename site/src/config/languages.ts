import { Language } from './languages.model.ts'
import type { LanguageInfo } from './languages.model.ts'

export const LANGUAGE_SYNC_KEY = 'lang'

export const LANGUAGES: Readonly<Record<Language, LanguageInfo>> = Object.freeze({
  [Language.TypeScript]: { label: 'TypeScript', lang: 'ts' },
  [Language.Python]: { label: 'Python', lang: 'python' },
  [Language.Go]: { label: 'Go', lang: 'go' },
  [Language.DotNet]: { label: '.NET', lang: 'csharp' },
  [Language.Rust]: { label: 'Rust', lang: 'rust' },
  [Language.Java]: { label: 'Java', lang: 'java' },
  [Language.Php]: { label: 'PHP', lang: 'php' },
})

export const EXAMPLE_MESSAGES = Object.freeze({
  missing: (id: string, language: Language) => `example ${id} has no ${language} region`,
  twoFiles: (id: string, first: string, second: string) =>
    `region ${id} is in both ${first} and ${second}`,
})
