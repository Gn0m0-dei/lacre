import { valueOf } from './value.adapter.js'
import type { KnownEncoding, LongEncoding, MalformedContent, RefusedValue } from './value.model.js'

export const UUID = '0190a6e2-7c3b-7d4e-8f50-61728394a5b6'

export const UUID_BYTES = 19

export const MAX_LEVELS = 64

export const nestedLists = (levels: number) => `${'['.repeat(levels)}${']'.repeat(levels)}`

const surrogateHalf = '\\ud83d'

export const knownEncodings: readonly KnownEncoding[] = [
  { label: 'negative zero as 0', value: -0, hex: '00' },
  { label: 'a whole float as an integer', value: 3.0, hex: '03' },
  { label: '1.5 as a 64-bit float', value: 1.5, hex: 'fb3ff8000000000000' },
  { label: '2^53 as a float', value: 2 ** 53, hex: 'fb4340000000000000' },
  { label: '-(2^53) as a float', value: -(2 ** 53), hex: 'fbc340000000000000' },
  { label: 'the largest integer', value: 2 ** 53 - 1, hex: '1b001fffffffffffff' },
  { label: 'the smallest integer', value: 1 - 2 ** 53, hex: '3b001ffffffffffffe' },
  { label: 'a UUID as tag 37', value: UUID, hex: 'd825500190a6e27c3b7d4e8f5061728394a5b6' },
  { label: 'a leading U+FEFF', value: '\ufeffa', hex: '64efbbbf61' },
  { label: 'the shorter key first', value: { aa: 1, b: 2 }, hex: 'a261620262616101' },
  {
    label: 'keys by their UTF-8 bytes and not their UTF-16 units',
    value: { '\u{1f511}': 1, '\uff5ea': 2 },
    hex: 'a264efbd9e610264f09f949101',
  },
  {
    label: 'an object without its undefined fields',
    value: { a: undefined, b: 1 },
    hex: 'a1616201',
  },
  { label: 'an object with only undefined fields', value: { a: undefined }, hex: 'a0' },
]

export const changingValues: readonly KnownEncoding[] = [
  {
    label: 'a list that a getter of an item shortens',
    value: valueOf(
      '(() => { const list = [{ get x() { list.length = 1; return 1 } }, 2, 3]; return list })()',
    ),
    hex: '83a16178010203',
  },
  {
    label: 'a list that a getter of an item makes longer',
    value: valueOf(
      '(() => { const list = [{ get x() { list.push(9); return 1 } }, 2]; return list })()',
    ),
    hex: '82a161780102',
  },
  {
    label: 'an object whose getter deletes a later field',
    value: valueOf('({ get a() { delete this.b; return 1 }, b: 2 })'),
    hex: 'a1616101',
  },
  {
    label: 'an object whose getter changes a later field',
    value: valueOf('({ get a() { this.b = 3; return 1 }, b: 2 })'),
    hex: 'a2616101616203',
  },
  {
    label: 'an object that a getter of a field inside it changes',
    value: valueOf(
      '(() => { const outer = { a: { get x() { delete outer.b; outer.c = 4; return 1 } }, b: 2 }; return outer })()',
    ),
    hex: 'a26161a1617801616202',
  },
]

export const longEncodings: readonly LongEncoding[] = [
  { label: 'a text of 65535 bytes', value: 'a'.repeat(65_535), head: '79ffff', length: 65_538 },
  { label: 'a text of 65536 bytes', value: 'a'.repeat(65_536), head: '7a00010000', length: 65_541 },
  {
    label: 'a list of 256 values',
    value: Array.from({ length: 256 }, () => null),
    head: '990100',
    length: 259,
  },
  {
    label: 'a list of 200000 values',
    value: Array.from({ length: 200_000 }, () => true),
    head: '9a00030d40',
    length: 200_005,
  },
]

const typeMessage = (place: string) =>
  `lacre: ${place} must be null, a boolean, a number, text, a list or a plain object; a date goes as text`

const finiteMessage = (place: string) => `lacre: ${place} must be a finite number`

const textMessage = (place: string) => `lacre: ${place} must be well-formed Unicode text`

const levelsMessage = (place: string) => `lacre: ${place} is nested deeper than 64 levels`

export const refusedTypes: readonly RefusedValue[] = [
  { label: 'undefined alone', script: 'undefined', message: typeMessage('the value') },
  {
    label: 'undefined in a list',
    script: '[1, undefined]',
    message: typeMessage('the value at [1]'),
  },
  { label: 'a hole in a list', script: '[1, , 3]', message: typeMessage('the value at [1]') },
  {
    label: 'a huge sparse list',
    script: 'Object.assign([1], { length: 4294967295 })',
    message: typeMessage('the value at [1]'),
  },
  {
    label: 'a date in a field of a field',
    script: '{ filters: { from: new Date(0) } }',
    message: typeMessage('the value at filters.from'),
  },
  {
    label: 'raw bytes',
    script: '{ raw: new Uint8Array(2) }',
    message: typeMessage('the value at raw'),
  },
  { label: 'a function', script: '{ run: () => 1 }', message: typeMessage('the value at run') },
  { label: 'a symbol', script: '[Symbol("secret")]', message: typeMessage('the value at [0]') },
  { label: 'a bigint', script: '{ id: 10n }', message: typeMessage('the value at id') },
  { label: 'a map', script: 'new Map([["a", 1]])', message: typeMessage('the value') },
  { label: 'a boxed text', script: 'new String("secret")', message: typeMessage('the value') },
  {
    label: 'a class instance',
    script: 'new (class { a = 1 })()',
    message: typeMessage('the value'),
  },
  {
    label: 'an object that inherits fields',
    script: 'Object.create({ a: 1 })',
    message: typeMessage('the value'),
  },
  {
    label: 'an object that inherits fields from one without a prototype',
    script: 'Object.create(Object.assign(Object.create(null), { a: 1 }))',
    message: typeMessage('the value'),
  },
  {
    label: 'a class instance with its own isPrototypeOf',
    script: 'new (class { a = 1; isPrototypeOf() { return true } })()',
    message: typeMessage('the value'),
  },
  {
    label: 'a list that gets a hole while it is read',
    script:
      '(() => { const list = [1, 2, 3]; let reads = 0; Object.defineProperty(list, 0, { get: () => { reads += 1; if (reads > 1) { delete list[1] } return 1 } }); return list })()',
    message: typeMessage('the value at [1]'),
  },
  {
    label: 'a value under a key of 65 characters, whose name is cut',
    script: `{ ["\\u{1f511}".repeat(65)]: new Date(0) }`,
    message: typeMessage(`the value at ["${'\u{1f511}'.repeat(64)}..."]`),
  },
  {
    label: 'a value under a key of 64 characters, whose name is whole',
    script: '{ ["k".repeat(64)]: new Date(0) }',
    message: typeMessage(`the value at ${'k'.repeat(64)}`),
  },
  {
    label: 'a symbol key',
    script: '{ filters: { [Symbol("secret")]: 1 } }',
    message: 'lacre: the value at filters has a key that is not text',
  },
  {
    label: 'a value under a key that is not a name',
    script: '{ "1": { "a.b": [new Date(0)] } }',
    message: typeMessage('the value at ["1"]["a.b"][0]'),
  },
]

export const refusedRanges: readonly RefusedValue[] = [
  { label: 'NaN', script: 'NaN', message: finiteMessage('the value') },
  { label: 'Infinity', script: '{ max: Infinity }', message: finiteMessage('the value at max') },
  { label: '-Infinity', script: '[-Infinity]', message: finiteMessage('the value at [0]') },
  {
    label: 'a lone high surrogate',
    script: `{ name: "secret${surrogateHalf}" }`,
    message: textMessage('the value at name'),
  },
  { label: 'a lone low surrogate', script: '"\\udd11\\ud83d"', message: textMessage('the value') },
  {
    label: 'a lone surrogate in a key',
    script: `{ filters: { "secret${surrogateHalf}": 1 } }`,
    message: 'lacre: the value at filters has a key that is not well-formed Unicode text',
  },
  {
    label: 'a list inside 64 lists',
    script: nestedLists(MAX_LEVELS + 1),
    message: levelsMessage(`the value at ${'[0]'.repeat(MAX_LEVELS)}`),
  },
  {
    label: 'an object that contains itself',
    script: '(() => { const loop = {}; loop.a = loop; return loop })()',
    message: levelsMessage(`the value at a${'.a'.repeat(MAX_LEVELS - 1)}`),
  },
]

const uuidHex = '0190a6e27c3b7d4e8f5061728394a5b6'

export const malformedContents: readonly MalformedContent[] = [
  { label: '3 in two bytes', hex: '1803' },
  { label: '23 in two bytes', hex: '1817' },
  { label: '255 in three bytes', hex: '1900ff' },
  { label: '65535 in five bytes', hex: '1a0000ffff' },
  { label: '2^32 - 1 in nine bytes', hex: '1b00000000ffffffff' },
  { label: 'a negative longer than needed', hex: '3817' },
  { label: 'the integer 2^53', hex: '1b0020000000000000' },
  { label: 'the integer 2^53 + 1', hex: '1b0020000000000001' },
  { label: 'the integer 2^64 - 1', hex: '1bffffffffffffffff' },
  { label: 'the integer -(2^53)', hex: '3b001fffffffffffff' },
  { label: 'the integer -(2^53) - 1', hex: '3b0020000000000000' },
  { label: 'a float that holds 3', hex: 'fb4008000000000000' },
  { label: 'a float that holds the largest integer', hex: 'fb433fffffffffffff' },
  { label: 'a float that holds zero', hex: 'fb0000000000000000' },
  { label: 'a float that holds negative zero', hex: 'fb8000000000000000' },
  { label: 'NaN', hex: 'fb7ff8000000000000' },
  { label: 'Infinity', hex: 'fb7ff0000000000000' },
  { label: '-Infinity', hex: 'fbfff0000000000000' },
  { label: 'a 16-bit float', hex: 'f93e00' },
  { label: 'a 32-bit float', hex: 'fa3fc00000' },
  { label: 'undefined', hex: 'f7' },
  { label: 'the simple value 0', hex: 'e0' },
  { label: 'the simple value 255', hex: 'f8ff' },
  { label: 'a break alone', hex: 'ff' },
  { label: 'bits 4-0 of 28', hex: '1c' },
  { label: 'bits 4-0 of 29', hex: '3d' },
  { label: 'bits 4-0 of 30', hex: '5e' },
  { label: 'an integer of indefinite length', hex: '1f' },
  { label: 'a list of indefinite length', hex: '9f01ff' },
  { label: 'an object of indefinite length', hex: 'bfff' },
  { label: 'a text of indefinite length', hex: '7f6161ff' },
  { label: 'a text with a length longer than needed', hex: '780161' },
  { label: 'invalid UTF-8', hex: '62c328' },
  { label: 'a surrogate in UTF-8', hex: '63eda080' },
  { label: 'an overlong UTF-8 form', hex: '62c1a1' },
  { label: 'invalid UTF-8 in a key', hex: 'a162c32801' },
  {
    label: 'a UUID as plain text',
    hex: '782430313930613665322d376333622d376434652d386635302d363137323833393461356236',
  },
  { label: 'keys out of order', hex: 'a2616201616102' },
  { label: 'keys sorted as text', hex: 'a262616101616202' },
  { label: 'a repeated key', hex: 'a2616101616102' },
  { label: 'an integer key', hex: 'a10102' },
  { label: 'a byte string as a key', hex: 'a1416101' },
  { label: 'a UUID tag as a key', hex: `a1d82550${uuidHex}01` },
  { label: 'a byte string', hex: '4100' },
  { label: 'a UUID without its tag', hex: `50${uuidHex}` },
  { label: 'tag 37 over 15 bytes', hex: `d8254f${uuidHex.slice(2)}` },
  { label: 'tag 37 over 17 bytes', hex: `d82551${uuidHex}00` },
  { label: 'tag 37 over a text of 16 bytes', hex: `d82570${'61'.repeat(16)}` },
  { label: 'tag 37 longer than needed', hex: `d9002550${uuidHex}` },
  { label: 'tag 36 over 16 bytes', hex: `d82450${uuidHex}` },
  { label: 'tag 1', hex: 'c100' },
  { label: 'a list inside 64 lists', hex: `${'81'.repeat(64)}80` },
  { label: 'an object inside 64 lists', hex: `${'81'.repeat(64)}a0` },
  { label: 'a list cut short', hex: '8201' },
  { label: 'an object without its last value', hex: 'a16161' },
  { label: 'a text cut short', hex: '6261' },
  { label: 'a list that claims 2^53 values', hex: '9b0020000000000000' },
  { label: 'a list that claims 2^32 - 1 values', hex: '9affffffff00' },
  { label: 'an object that claims 2^53 entries', hex: 'bb0020000000000000' },
  { label: 'an object that claims 2^63 entries', hex: 'bb8000000000000000' },
  { label: 'a text that claims 2^64 - 1 bytes', hex: '7bffffffffffffffff' },
]
