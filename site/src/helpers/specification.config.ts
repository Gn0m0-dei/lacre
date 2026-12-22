import { SITE } from '#config/site.ts'

export const SPECIFICATION = Object.freeze({
  description:
    'The lacre v2 wire format, byte by byte: the passphrase and the keys, the token, the values, opening, the errors and the test vectors.',
  editUrl: `${SITE.repository}/edit/main/SPEC.md`,
  filePath: 'src/content/docs/specification.md',
  id: 'specification',
  lineBreak: '\n',
  loader: 'lacre-docs',
  source: '../SPEC.md',
  textEncoding: 'utf8',
  titleMark: '# ',
})

export const SPECIFICATION_MESSAGES = Object.freeze({
  missingTitle: 'SPEC.md must start with a level-1 heading, its title',
})
