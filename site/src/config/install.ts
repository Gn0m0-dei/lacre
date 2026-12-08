import { InstallFormat } from './install.model.ts'
import type { InstallBlock } from './install.model.ts'
import { Language } from './languages.model.ts'

const NEWLINE = '\n'

const lines = (...text: readonly string[]) => text.join(NEWLINE)

export const INSTALL: Readonly<Record<Language, readonly InstallBlock[]>> = Object.freeze({
  [Language.TypeScript]: [{ code: 'npm install lacre', format: InstallFormat.Shell }],
  [Language.Python]: [{ code: 'pip install lacre', format: InstallFormat.Shell }],
  [Language.Go]: [
    { code: 'go get github.com/Gn0m0-dei/lacre/ports/go', format: InstallFormat.Shell },
  ],
  [Language.DotNet]: [{ code: 'dotnet add package Lacre', format: InstallFormat.Shell }],
  [Language.Rust]: [
    {
      code: lines('[dependencies]', 'lacre = "0.1"', 'base64 = "0.23.1"'),
      format: InstallFormat.Toml,
    },
  ],
  [Language.Java]: [
    {
      code: lines(
        '<dependency>',
        '  <groupId>io.github.gn0m0-dei</groupId>',
        '  <artifactId>lacre</artifactId>',
        '  <version>0.1.0</version>',
        '</dependency>',
      ),
      format: InstallFormat.Xml,
    },
  ],
  [Language.Php]: [{ code: 'composer require gn0m0-dei/lacre', format: InstallFormat.Shell }],
})
