import { Language } from '#config/languages.model.ts'
import { languageRegions } from './examples.ts'

export const EXAMPLE_SOURCES: ReadonlyMap<Language, ReadonlyMap<string, string>> = new Map([
  [
    Language.TypeScript,
    languageRegions(
      import.meta.glob<string>('#repo/packages/lacre/snippets/*.ts', {
        eager: true,
        import: 'default',
        query: '?raw',
      }),
    ),
  ],
  [
    Language.Python,
    languageRegions(
      import.meta.glob<string>('#repo/ports/python/snippets/*.py', {
        eager: true,
        import: 'default',
        query: '?raw',
      }),
    ),
  ],
  [
    Language.Go,
    languageRegions(
      import.meta.glob<string>('#repo/ports/go/example*_test.go', {
        eager: true,
        import: 'default',
        query: '?raw',
      }),
    ),
  ],
  [
    Language.DotNet,
    languageRegions(
      import.meta.glob<string>('#repo/ports/dotnet/tests/Lacre.Tests/Snippets/*.cs', {
        eager: true,
        import: 'default',
        query: '?raw',
      }),
    ),
  ],
  [
    Language.Rust,
    languageRegions(
      import.meta.glob<string>('#repo/ports/rust/tests/snippets*.rs', {
        eager: true,
        import: 'default',
        query: '?raw',
      }),
    ),
  ],
  [
    Language.Java,
    languageRegions(
      import.meta.glob<string>(
        '#repo/ports/java/src/test/java/io/github/gn0m0_dei/lacre/snippets/*.java',
        { eager: true, import: 'default', query: '?raw' },
      ),
    ),
  ],
  [
    Language.Php,
    languageRegions(
      import.meta.glob<string>('#repo/ports/php/tests/Snippets/*.php', {
        eager: true,
        import: 'default',
        query: '?raw',
      }),
    ),
  ],
])
