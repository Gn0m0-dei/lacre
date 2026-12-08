import { SITE } from '#config/site.ts'

export const SPECIFICATION = Object.freeze({
  description:
    'The lacre v1 wire format: the token text, the header, the keys, both modes, padding, decoding, the codecs and the errors.',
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
