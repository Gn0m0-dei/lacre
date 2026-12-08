import { InstallFormat } from './install.model.ts'
import type { InstallBlock } from './install.model.ts'
import { Language } from './languages.model.ts'
import { SITE } from './site.ts'

const NEWLINE = '\n'

const CLONE = `git clone ${SITE.repository}`

const lines = (...text: readonly string[]) => text.join(NEWLINE)

export const INSTALL: Readonly<Record<Language, readonly InstallBlock[]>> = Object.freeze({
  [Language.TypeScript]: [{ code: 'npm install lacre', format: InstallFormat.Shell }],
  [Language.Python]: [
    {
      code: `pip install "lacre @ git+${SITE.repository}#subdirectory=ports/python"`,
      format: InstallFormat.Shell,
    },
  ],
  [Language.Go]: [
    { code: 'go get github.com/Gn0m0-dei/lacre/ports/go@main', format: InstallFormat.Shell },
  ],
  [Language.DotNet]: [
    { code: CLONE, format: InstallFormat.Shell },
    {
      code: lines(
        '<ItemGroup>',
        '  <ProjectReference Include="path/to/lacre/ports/dotnet/src/Lacre/Lacre.csproj" />',
        '</ItemGroup>',
      ),
      format: InstallFormat.Xml,
    },
  ],
  [Language.Rust]: [
    { code: CLONE, format: InstallFormat.Shell },
    {
      code: lines(
        '[dependencies]',
        'lacre = { path = "path/to/lacre/ports/rust" }',
        'base64 = "0.23.1"',
      ),
      format: InstallFormat.Toml,
    },
  ],
  [Language.Java]: [
    {
      code: lines(CLONE, 'cd lacre/ports/java', './mvnw -B install'),
      format: InstallFormat.Shell,
    },
    {
      code: lines(
        '<dependency>',
        '  <groupId>io.github.gn0m0-dei</groupId>',
        '  <artifactId>lacre</artifactId>',
        '  <version>0.0.0</version>',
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
