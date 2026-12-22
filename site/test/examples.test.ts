import { describe, expect, it } from 'vite-plus/test'
import { Language } from '#config/languages.model.ts'
import { examplesFrom, languageExampleFrom, languageRegions } from '#helpers/examples.ts'

const QUICK_START = 'quick-start'

const regionsFor = (id: string): ReadonlyMap<Language, ReadonlyMap<string, string>> =>
  new Map(
    Object.values(Language).map((language) => [language, new Map([[id, `${language} code`]])]),
  )

describe('examplesFrom', () => {
  it('returns one example per language, in the fixed order, with its label and highlighting', () => {
    const examples = examplesFrom(regionsFor(QUICK_START), QUICK_START)

    expect(examples.map(({ label }) => label)).toEqual([
      'TypeScript',
      'Python',
      'Go',
      '.NET',
      'Rust',
      'Java',
      'PHP',
    ])
    expect(examples.map(({ lang }) => lang)).toEqual([
      'ts',
      'python',
      'go',
      'csharp',
      'rust',
      'java',
      'php',
    ])
    expect(examples.map(({ code }) => code)).toEqual(
      Object.values(Language).map((language) => `${language} code`),
    )
  })

  it('names the example and the first language without its region', () => {
    const sources = new Map(regionsFor(QUICK_START)).set(Language.Go, new Map())

    expect(() => examplesFrom(sources, QUICK_START)).toThrow('example quick-start has no go region')
  })

  it('names the first language of an example that no language has', () => {
    expect(() => examplesFrom(regionsFor(QUICK_START), 'missing')).toThrow(
      'example missing has no typescript region',
    )
  })
})

describe('languageExampleFrom', () => {
  it('returns the region of one language', () => {
    const example = languageExampleFrom(regionsFor('own-types'), Language.Python, 'own-types')

    expect(example).toEqual({
      code: 'python code',
      label: 'Python',
      lang: 'python',
      language: Language.Python,
    })
  })
})

describe('languageRegions', () => {
  it('merges the regions of every file of one language', () => {
    const regions = languageRegions({
      'quick_start.py': '# region quick-start\nlacre = Lacre(passphrase)\n# endregion',
      'expiry.py': '# region expiry\ntoken = lacre.seal(value)\n# endregion',
    })

    expect(regions).toEqual(
      new Map([
        ['quick-start', 'lacre = Lacre(passphrase)'],
        ['expiry', 'token = lacre.seal(value)'],
      ]),
    )
  })

  it('names both files of an id that two files mark', () => {
    expect(() =>
      languageRegions({
        'a.py': '# region expiry\na\n# endregion',
        'b.py': '# region expiry\nb\n# endregion',
      }),
    ).toThrow('region expiry is in both a.py and b.py')
  })
})
