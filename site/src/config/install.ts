import { InstallFormat } from './install.model.ts'
import type { InstallBlock } from './install.model.ts'
import { Language } from './languages.model.ts'
import { SITE } from './site.ts'

const NEWLINE = '\n'

const CLONE = `git clone ${SITE.repository}`

const lines = (...text: readonly string[]) => text.join(NEWLINE)

export const RUST_DEV_PROFILE: InstallBlock = Object.freeze({
  code: lines('[profile.dev.package."*"]', 'opt-level = 1'),
  format: InstallFormat.Toml,
})

export const INSTALL: Readonly<Record<Language, readonly InstallBlock[]>> = Object.freeze({
  [Language.TypeScript]: [{ code: 'pnpm add @gn0m0-dei/lacre', format: InstallFormat.Shell }],
  [Language.Python]: [{ code: 'pip install lacre', format: InstallFormat.Shell }],
  [Language.Go]: [
    { code: 'go get github.com/Gn0m0-dei/lacre/ports/go', format: InstallFormat.Shell },
  ],
  [Language.DotNet]: [{ code: 'dotnet add package Lacre', format: InstallFormat.Shell }],
  [Language.Rust]: [
    {
      code: lines('[dependencies]', 'lacre = "0.2"'),
      format: InstallFormat.Toml,
    },
  ],
  [Language.Java]: [
    {
      code: lines(
        '<dependency>',
        '  <groupId>io.github.gn0m0-dei</groupId>',
        '  <artifactId>lacre</artifactId>',
        '  <version>0.2.0</version>',
        '</dependency>',
      ),
      format: InstallFormat.Xml,
    },
  ],
  [Language.Php]: [
    {
      code: lines(
        CLONE,
        'cd your-project',
        'composer config repositories.lacre path ../lacre/ports/php',
        'composer require gn0m0-dei/lacre:@dev',
      ),
      format: InstallFormat.Shell,
    },
  ],
})
