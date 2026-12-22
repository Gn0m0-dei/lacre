import { FieldKind, type ValueForm, ValueMode } from './playground.model.ts'

export const FIELD_KIND_LABELS = Object.freeze({
  [FieldKind.Text]: 'String',
  [FieldKind.Number]: 'Number',
  [FieldKind.Boolean]: 'Boolean',
  [FieldKind.List]: 'Array of strings',
  [FieldKind.NumberList]: 'Array of numbers',
})

export const VALUE_TEXT = Object.freeze({
  number: /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i,
  exponent: /e.*$/i,
  notDigit: /\D/g,
  outerZeros: /^0+|0+$/g,
  stringOrNumber: /"[^"\\]*(?:\\.[^"\\]*)*"|-?\d[\d.e+-]*/gi,
  nameOrBrace: /("[^"\\]*(?:\\.[^"\\]*)*")\s*:|"[^"\\]*(?:\\.[^"\\]*)*"|[{}]/g,
  objectStart: '{',
  objectEnd: '}',
  true: /^\s*true\s*$/i,
  quote: '"',
  lineBreak: /\r\n|\r|\n/,
  lineJoiner: '\n',
  textJoiner: ', ',
  indent: 2,
})

export const FIELD_PROBLEMS = Object.freeze({
  noName: 'Give this field a name.',
  repeatedName: (name: string) =>
    `There is already a field called “${name}”. Give this one another name.`,
  number:
    'Write a number with digits, such as 20, -3 or 1.5. To keep zeros at the start, choose String.',
  longNumber: 'This number cannot be kept exactly. Choose String to keep it as it is written.',
  listedNumber: (text: string) =>
    `“${text}” is not a number. Write one number on each line, such as 20, -3 or 1.5.`,
  listedLongNumber: (text: string) =>
    `“${text}” cannot be kept exactly. Choose Array of strings to keep it as it is written.`,
  brokenText: 'This holds half of a character, such as a cut emoji. Delete it and type it again.',
})

export const JSON_PROBLEMS = Object.freeze({
  empty: 'Paste some JSON here, such as { "status": "active" }.',
  notJson:
    'This is not valid JSON. Check that every text and every name has double quotes, and that no comma or bracket is missing or left over.',
  longNumber: (number: string) =>
    `The number ${number} cannot be kept exactly. Put it between double quotes, to keep it as a string.`,
  repeatedName: (name: string) =>
    `The name “${name}” is there twice in the same object, and only one of its values would be kept. Change one of the names.`,
  tooDeep: 'This has more than 64 lists or objects one inside another, which is the most allowed.',
  brokenText:
    'A text here holds half of a character, such as a cut emoji. Delete it and type it again.',
})

const stays = 'so this value stays as JSON.'

export const MISFITS = Object.freeze({
  notAnObject: `Fields need a name for each value, as in { "status": "active" }, and this has none, ${stays}`,
  noName: `One of the names is empty, and a field needs a name, ${stays}`,
  brokenName: `One of the names has a line break, and a field is a single line, ${stays}`,
  nested: (name: string) => `“${name}” has other fields inside, ${stays}`,
  nothing: (name: string) => `“${name}” is null, and no kind of field can hold that, ${stays}`,
  lineBreak: (name: string) => `“${name}” has a line break, and a field is a single line, ${stays}`,
  mixedList: (name: string) =>
    `“${name}” is an array, and a field only takes arrays of strings or arrays of numbers, ${stays}`,
  unwritableList: (name: string) =>
    `“${name}” is an array where a string is empty or has a line break, ${stays}`,
})

export const EXAMPLE_VALUE: ValueForm = Object.freeze({
  mode: ValueMode.Fields,
  fields: Object.freeze([
    { name: 'status', kind: FieldKind.List, text: 'active\npending' },
    { name: 'minPrice', kind: FieldKind.Number, text: '20' },
    { name: 'search', kind: FieldKind.Text, text: 'lamp' },
    { name: 'page', kind: FieldKind.Number, text: '3' },
  ]),
  json: '',
})
