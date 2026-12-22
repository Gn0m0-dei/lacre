import { defineConfig } from 'vite-plus'

export default defineConfig({
  fmt: {
    ignorePatterns: [
      '**/dist/**',
      '**/coverage/**',
      'site/.astro/**',
      'spec/vectors/**',
      'ports/dotnet/**/packages.lock.json',
    ],
    singleQuote: true,
    semi: false,
    sortPackageJson: true,
  },
  lint: {
    plugins: ['typescript'],
    jsPlugins: ['./lint/lacre.plugin.ts'],
    ignorePatterns: ['**/dist/**', '**/coverage/**', 'site/.astro/**'],
    options: { typeAware: true, typeCheck: true },
    rules: {
      'typescript/no-explicit-any': 'error',
      'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      'typescript/no-non-null-assertion': 'error',
      'lacre/expressions-not-loops': 'error',
    },
    overrides: [
      {
        files: ['**/*.ts'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: '^\\.\\./',
                  message: 'Import through a # alias of package.json; only ./ is relative.',
                },
              ],
            },
          ],
          'no-restricted-exports': [
            'error',
            {
              restrictDefaultExports: {
                direct: true,
                named: true,
                defaultFrom: true,
                namedFrom: true,
                namespaceFrom: true,
              },
            },
          ],
          'no-magic-numbers': [
            'error',
            {
              ignore: [-1, 0, 1],
              ignoreEnums: true,
              ignoreNumericLiteralTypes: true,
              ignoreTypeIndexes: true,
              ignoreReadonlyClassProperties: true,
              enforceConst: true,
            },
          ],
          'no-console': ['error', { allow: ['error'] }],
          curly: ['error', 'all'],
          'typescript/no-unnecessary-type-arguments': 'error',
          'typescript/no-unnecessary-type-parameters': 'error',
          'typescript/no-unsafe-argument': 'error',
          'typescript/no-unsafe-assignment': 'error',
          'typescript/no-unsafe-call': 'error',
          'typescript/no-unsafe-member-access': 'error',
          'typescript/no-unsafe-return': 'error',
          'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
          'typescript/ban-ts-comment': 'error',
          'func-style': ['error', 'expression'],
        },
      },
      { files: ['**/test/**'], plugins: ['vitest'], rules: { 'no-magic-numbers': 'off' } },
      {
        files: ['packages/lacre/snippets/**'],
        rules: { 'no-magic-numbers': 'off', 'no-console': ['error', { allow: ['log'] }] },
      },
      {
        files: ['**/vite.config.ts', 'lint/lacre.plugin.ts', 'site/astro.config.ts'],
        rules: { 'no-restricted-exports': 'off' },
      },
    ],
  },
  staged: { '*': 'vp check --fix --no-error-on-unmatched-pattern' },
})
