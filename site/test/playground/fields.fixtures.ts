import { FieldKind, FormPlace, type ValueField } from '#playground/playground.model.ts'
import type {
  FieldCase,
  FieldProblemCase,
  JsonProblemCase,
  KindCase,
  MisfitCase,
} from './playground.model.ts'

export const textField = (name: string, text: string): ValueField => ({
  name,
  kind: FieldKind.Text,
  text,
})

const numberField = (text: string): ValueField => ({ name: 'page', kind: FieldKind.Number, text })

const listField = (text: string): ValueField => ({ name: 'status', kind: FieldKind.List, text })

const numbersField = (text: string): ValueField => ({
  name: 'ids',
  kind: FieldKind.NumberList,
  text,
})

const booleanField = (text: string): ValueField => ({ name: 'sold', kind: FieldKind.Boolean, text })

export const FIELD_CASES: readonly FieldCase[] = [
  { title: 'text', field: textField('search', 'lamp'), value: { search: 'lamp' } },
  { title: 'empty text', field: textField('search', ''), value: { search: '' } },
  { title: 'spaces around a text', field: textField('search', ' a '), value: { search: ' a ' } },
  { title: 'digits as text', field: textField('code', '007'), value: { code: '007' } },
  { title: 'a whole number', field: numberField('20'), value: { page: 20 } },
  { title: 'a decimal below zero', field: numberField('-1.5'), value: { page: -1.5 } },
  { title: 'a number with an exponent', field: numberField('1e+300'), value: { page: 1e300 } },
  {
    title: 'the largest whole number',
    field: numberField('9007199254740991'),
    value: { page: 9007199254740991 },
  },
  { title: 'true', field: booleanField('true'), value: { sold: true } },
  { title: 'false', field: booleanField('false'), value: { sold: false } },
  {
    title: 'a list, a text on each line',
    field: listField('active\non hold, paid'),
    value: { status: ['active', 'on hold, paid'] },
  },
  { title: 'an empty list', field: listField(''), value: { status: [] } },
  {
    title: 'a list of numbers, one on each line',
    field: numbersField('5\n12\n-1.5'),
    value: { ids: [5, 12, -1.5] },
  },
  {
    title: 'a name that JavaScript reserves',
    field: textField('__proto__', 'x'),
    value: Object.fromEntries([['__proto__', 'x']]),
  },
]

export const LOOSE_NUMBER_CASES: readonly FieldCase[] = [
  { title: 'an empty list of numbers', field: numbersField(''), value: { ids: [] } },
  {
    title: 'spaces and empty lines among numbers',
    field: numbersField(' 5 \n\n  \n12'),
    value: { ids: [5, 12] },
  },
]

const NUMBER_FORM =
  'Write a number with digits, such as 20, -3 or 1.5. To keep zeros at the start, choose String.'

const NUMBER_LONG = 'This number cannot be kept exactly. Choose String to keep it as it is written.'

const BROKEN = 'This holds half of a character, such as a cut emoji. Delete it and type it again.'

const numberProblem = (title: string, text: string, message: string): FieldProblemCase => ({
  title,
  fields: [textField('search', 'lamp'), numberField(text)],
  problem: { place: FormPlace.FieldText, message, fieldIndex: 1 },
})

const numbersProblem = (title: string, text: string, message: string): FieldProblemCase => ({
  title,
  fields: [textField('search', 'lamp'), numbersField(text)],
  problem: { place: FormPlace.FieldText, message, fieldIndex: 1 },
})

export const FIELD_PROBLEM_CASES: readonly FieldProblemCase[] = [
  numbersProblem(
    'a list of numbers with a word',
    '5\nlamp',
    '“lamp” is not a number. Write one number on each line, such as 20, -3 or 1.5.',
  ),
  numbersProblem(
    'several numbers on one line',
    '5, 12',
    '“5, 12” is not a number. Write one number on each line, such as 20, -3 or 1.5.',
  ),
  numbersProblem(
    'a list with a number that would be rounded',
    '5\n9007199254740993',
    '“9007199254740993” cannot be kept exactly. Choose Array of strings to keep it as it is written.',
  ),
  numberProblem('a number left empty', '', NUMBER_FORM),
  numberProblem('a number with letters', 'twenty', NUMBER_FORM),
  numberProblem('a decimal comma', '1,5', NUMBER_FORM),
  numberProblem('zeros at the start', '007', NUMBER_FORM),
  numberProblem('a hexadecimal number', '0x10', NUMBER_FORM),
  numberProblem('a number that would be rounded', '9007199254740993', NUMBER_LONG),
  numberProblem('a decimal that would be rounded', '0.12345678901234567891', NUMBER_LONG),
  numberProblem('a number without end', '1e999', NUMBER_LONG),
  numberProblem('a number that would become zero', '1e-999', NUMBER_LONG),
  {
    title: 'a value with no name',
    fields: [textField('', 'lamp')],
    problem: { place: FormPlace.FieldName, message: 'Give this field a name.', fieldIndex: 0 },
  },
  {
    title: 'a repeated name, in the second field',
    fields: [textField('search', 'lamp'), textField('search', 'sofa')],
    problem: {
      place: FormPlace.FieldName,
      message: 'There is already a field called “search”. Give this one another name.',
      fieldIndex: 1,
    },
  },
  {
    title: 'half of an emoji in a value',
    fields: [textField('search', '\ud83d')],
    problem: { place: FormPlace.FieldText, message: BROKEN, fieldIndex: 0 },
  },
  {
    title: 'half of an emoji in a name',
    fields: [textField('\ud83d', 'lamp')],
    problem: { place: FormPlace.FieldName, message: BROKEN, fieldIndex: 0 },
  },
]

const NOT_JSON =
  'This is not valid JSON. Check that every text and every name has double quotes, and that no comma or bracket is missing or left over.'

export const nestedJson = (levels: number) => '['.repeat(levels) + ']'.repeat(levels)

const repeatedName = (title: string, json: string, name: string): JsonProblemCase => ({
  title,
  json,
  message: `The name “${name}” is there twice in the same object, and only one of its values would be kept. Change one of the names.`,
})

export const DISTINCT_NAMES_JSON: readonly string[] = [
  '{ "a": { "a": 1 }, "b": { "a": 2 } }',
  '[{ "a": 1 }, { "a": 2 }]',
  '{ "a": "a", "b": ["a", "a"] }',
  String.raw`{ "a": "\"a\": 1, {", "b": "}\"a\":" }`,
  '{ "__proto__": 1, "constructor": 2 }',
]

export const JSON_PROBLEM_CASES: readonly JsonProblemCase[] = [
  {
    title: 'nothing',
    json: ' \n',
    message: 'Paste some JSON here, such as { "status": "active" }.',
  },
  { title: 'a comma left over', json: '{ "page": 3, }', message: NOT_JSON },
  { title: 'single quotes', json: "{ 'page': 3 }", message: NOT_JSON },
  {
    title: 'a number that would be rounded',
    json: '{ "a": "9007199254740993", "id": 9007199254740993 }',
    message:
      'The number 9007199254740993 cannot be kept exactly. Put it between double quotes, to keep it as a string.',
  },
  {
    title: 'a number without end',
    json: '[1e999]',
    message:
      'The number 1e999 cannot be kept exactly. Put it between double quotes, to keep it as a string.',
  },
  repeatedName('a repeated name', '{ "a": 1, "a": 2 }', 'a'),
  repeatedName('a name repeated inside', '[{ "b": { "a": 1, "c": {}, "a" : 2 } }]', 'a'),
  repeatedName('a repeated name written in two ways', String.raw`{ "a": 1, "\u0061": 2 }`, 'a'),
  repeatedName('a repeated name with quotes', String.raw`{ "\"{": 1, "\"{": 2 }`, '"{'),
  {
    title: 'more than 64 levels',
    json: nestedJson(65),
    message:
      'This has more than 64 lists or objects one inside another, which is the most allowed.',
  },
  {
    title: 'half of an emoji',
    json: String.raw`{ "search": "\ud83d" }`,
    message:
      'A text here holds half of a character, such as a cut emoji. Delete it and type it again.',
  },
]

export const MISFIT_CASES: readonly MisfitCase[] = [
  {
    title: 'a value with fields inside',
    value: { page: 3, price: { from: 20 } },
    misfits: ['“price” has other fields inside, so this value stays as JSON.'],
  },
  {
    title: 'a list of numbers and texts',
    value: { ids: [5, 'a'] },
    misfits: [
      '“ids” is an array, and a field only takes arrays of strings or arrays of numbers, so this value stays as JSON.',
    ],
  },
  {
    title: 'a list of lists',
    value: { ids: [[5], [12]] },
    misfits: [
      '“ids” is an array, and a field only takes arrays of strings or arrays of numbers, so this value stays as JSON.',
    ],
  },
  {
    title: 'a list with an empty text',
    value: { status: [''] },
    misfits: [
      '“status” is an array where a string is empty or has a line break, so this value stays as JSON.',
    ],
  },
  {
    title: 'a list with a line break',
    value: { status: ['a\nb'] },
    misfits: [
      '“status” is an array where a string is empty or has a line break, so this value stays as JSON.',
    ],
  },
  {
    title: 'a text with a line break',
    value: { note: 'a\nb' },
    misfits: [
      '“note” has a line break, and a field is a single line, so this value stays as JSON.',
    ],
  },
  {
    title: 'null',
    value: { note: null },
    misfits: ['“note” is null, and no kind of field can hold that, so this value stays as JSON.'],
  },
  {
    title: 'a name with a line break',
    value: { 'a\nb': 'x' },
    misfits: [
      'One of the names has a line break, and a field is a single line, so this value stays as JSON.',
    ],
  },
  {
    title: 'an empty name',
    value: { '': 'x' },
    misfits: ['One of the names is empty, and a field needs a name, so this value stays as JSON.'],
  },
  ...['lamp', 3, true, null, ['a']].map((value) => ({
    title: `${JSON.stringify(value)}, which has no names`,
    value,
    misfits: [
      'Fields need a name for each value, as in { "status": "active" }, and this has none, so this value stays as JSON.',
    ],
  })),
]

export const KIND_CASES: readonly KindCase[] = [
  { title: 'a text to boolean', from: textField('sold', 'lamp'), to: booleanField('false') },
  { title: 'the text true to boolean', from: textField('sold', 'true'), to: booleanField('true') },
  {
    title: 'the text True to boolean',
    from: textField('sold', ' True '),
    to: booleanField('true'),
  },
  {
    title: 'the text trueish to boolean',
    from: textField('sold', 'trueish'),
    to: booleanField('false'),
  },
  { title: 'a text to a number', from: textField('page', '20'), to: numberField('20') },
  { title: 'a text to a list', from: textField('status', 'a'), to: listField('a') },
  {
    title: 'a list of texts to a list of numbers',
    from: { ...numbersField('5\n12'), kind: FieldKind.List },
    to: numbersField('5\n12'),
  },
  {
    title: 'a list of numbers to a list of texts',
    from: numbersField('5\n12'),
    to: { ...numbersField('5\n12'), kind: FieldKind.List },
  },
  {
    title: 'a list of numbers to a text',
    from: numbersField('5\n12'),
    to: textField('ids', '5, 12'),
  },
  { title: 'a list to a text', from: listField('a\nb'), to: textField('status', 'a, b') },
]
