import { LACRE } from '#repo/packages/lacre/src/lacre.config.ts'
import type {
  LacreEntry,
  LacreValue,
  ListRecognizer,
} from '#repo/packages/lacre/src/lacre.model.ts'
import { encodeValue } from '#repo/packages/lacre/src/value-writer.ts'
import { FIELD_PROBLEMS, JSON_PROBLEMS, MISFITS, VALUE_TEXT } from './fields.config.ts'
import {
  BooleanText,
  FieldKind,
  type FieldReader,
  type FieldsReading,
  FormPlace,
  type FormProblem,
  type JsonReader,
  type ModeSwitch,
  type ValueField,
  type ValueForm,
  ValueMode,
  type ValueReading,
} from './playground.model.ts'
import { repeatedNamesIn } from './repeated-name.ts'

const lists: ListRecognizer = Array

const jsonReader: JsonReader<LacreValue> = JSON

const linesOf = (text: string) => text.split(VALUE_TEXT.lineBreak).filter(Boolean)

const numbersOf = (text: string) =>
  linesOf(text)
    .map((line) => line.trim())
    .filter(Boolean)

const FIELD_READERS: Readonly<Record<FieldKind, FieldReader>> = Object.freeze({
  [FieldKind.Text]: (text: string) => text,
  [FieldKind.Number]: Number,
  [FieldKind.Boolean]: (text: string) => text === BooleanText.True,
  [FieldKind.List]: linesOf,
  [FieldKind.NumberList]: (text: string) => numbersOf(text).map(Number),
})

const significantDigits = (number: string) =>
  number
    .replace(VALUE_TEXT.exponent, '')
    .replaceAll(VALUE_TEXT.notDigit, '')
    .replaceAll(VALUE_TEXT.outerZeros, '')

const isKeptExactly = (number: string) =>
  significantDigits(number) === significantDigits(String(Number(number)))

const numberMessages = (text: string) => {
  if (!VALUE_TEXT.number.test(text)) {
    return [FIELD_PROBLEMS.number]
  }
  return isKeptExactly(text) ? [] : [FIELD_PROBLEMS.longNumber]
}

const listedNumberMessages = (text: string) => {
  if (!VALUE_TEXT.number.test(text)) {
    return [FIELD_PROBLEMS.listedNumber(text)]
  }
  return isKeptExactly(text) ? [] : [FIELD_PROBLEMS.listedLongNumber(text)]
}

const textMessages = ({ kind, text }: ValueField) => {
  if (kind === FieldKind.Number) {
    return numberMessages(text.trim())
  }
  if (kind === FieldKind.NumberList) {
    return numbersOf(text).flatMap(listedNumberMessages).slice(0, 1)
  }
  return text.isWellFormed() ? [] : [FIELD_PROBLEMS.brokenText]
}

const nameMessages = (name: string, earlierFields: readonly ValueField[]) => {
  if (!name) {
    return [FIELD_PROBLEMS.noName]
  }
  if (!name.isWellFormed()) {
    return [FIELD_PROBLEMS.brokenText]
  }
  const isRepeated = earlierFields.some((field) => field.name === name)
  return isRepeated ? [FIELD_PROBLEMS.repeatedName(name)] : []
}

const isBlank = ({ name, text }: ValueField) => !name && !text

const fieldProblems = (
  field: ValueField,
  fieldIndex: number,
  fields: readonly ValueField[],
): readonly FormProblem[] =>
  isBlank(field)
    ? []
    : [
        ...nameMessages(field.name, fields.slice(0, fieldIndex)).map((message) => ({
          place: FormPlace.FieldName,
          message,
          fieldIndex,
        })),
        ...textMessages(field).map((message) => ({
          place: FormPlace.FieldText,
          message,
          fieldIndex,
        })),
      ]

const readFields = (fields: readonly ValueField[]): ValueReading => {
  const problems = fields.flatMap(fieldProblems)
  if (problems.length) {
    return { isValid: false, problems }
  }
  const entries = fields
    .filter((field) => !isBlank(field))
    .map(({ name, kind, text }): LacreEntry => [name, FIELD_READERS[kind](text)])
  return { isValid: true, value: Object.fromEntries(entries) }
}

const jsonProblem = (message: string): ValueReading => ({
  isValid: false,
  problems: [{ place: FormPlace.Json, message }],
})

const roundedNumberIn = (json: string) =>
  json
    .match(VALUE_TEXT.stringOrNumber)
    ?.find((token) => !token.startsWith(VALUE_TEXT.quote) && !isKeptExactly(token))

const checkSealable = (value: LacreValue): ValueReading => {
  try {
    encodeValue(value)
    return { isValid: true, value }
  } catch (error) {
    if (error instanceof RangeError) {
      const isTooDeep = error.message.endsWith(LACRE.value.messages.levels)
      return jsonProblem(isTooDeep ? JSON_PROBLEMS.tooDeep : JSON_PROBLEMS.brokenText)
    }
    throw error
  }
}

const parseJson = (json: string): ValueReading => {
  try {
    return { isValid: true, value: jsonReader.parse(json) }
  } catch {
    return jsonProblem(JSON_PROBLEMS.notJson)
  }
}

const readJson = (json: string): ValueReading => {
  if (!json.trim()) {
    return jsonProblem(JSON_PROBLEMS.empty)
  }
  const parsed = parseJson(json)
  if (!parsed.isValid) {
    return parsed
  }
  const [repeatedName] = repeatedNamesIn(json)
  if (repeatedName != null) {
    return jsonProblem(JSON_PROBLEMS.repeatedName(repeatedName))
  }
  const roundedNumber = roundedNumberIn(json)
  return roundedNumber
    ? jsonProblem(JSON_PROBLEMS.longNumber(roundedNumber))
    : checkSealable(parsed.value)
}

export const readValue = ({ mode, fields, json }: ValueForm): ValueReading =>
  mode === ValueMode.Fields ? readFields(fields) : readJson(json)

const fitting = (name: string, kind: FieldKind, text: string): FieldsReading => ({
  fields: [{ name, kind, text }],
  misfits: [],
})

const misfit = (message: string): FieldsReading => ({ fields: [], misfits: [message] })

const listFieldOf = (name: string, list: readonly LacreValue[]) => {
  if (list.length && list.every((item) => typeof item === 'number')) {
    return fitting(name, FieldKind.NumberList, list.join(VALUE_TEXT.lineJoiner))
  }
  const texts = list.filter((item) => typeof item === 'string')
  if (texts.length < list.length) {
    return misfit(MISFITS.mixedList(name))
  }
  const areLines = texts.every((text) => text && !VALUE_TEXT.lineBreak.test(text))
  return areLines
    ? fitting(name, FieldKind.List, texts.join(VALUE_TEXT.lineJoiner))
    : misfit(MISFITS.unwritableList(name))
}

const fieldOf = ([name, value]: LacreEntry): FieldsReading => {
  if (!name) {
    return misfit(MISFITS.noName)
  }
  if (VALUE_TEXT.lineBreak.test(name)) {
    return misfit(MISFITS.brokenName)
  }
  if (value === null) {
    return misfit(MISFITS.nothing(name))
  }
  switch (typeof value) {
    case 'string':
      return VALUE_TEXT.lineBreak.test(value)
        ? misfit(MISFITS.lineBreak(name))
        : fitting(name, FieldKind.Text, value)
    case 'number':
      return fitting(name, FieldKind.Number, String(value))
    case 'boolean':
      return fitting(name, FieldKind.Boolean, value ? BooleanText.True : BooleanText.False)
    default:
      return lists.isArray(value) ? listFieldOf(name, value) : misfit(MISFITS.nested(name))
  }
}

export const fieldsOf = (value: LacreValue): FieldsReading => {
  if (value === null || typeof value !== 'object' || lists.isArray(value)) {
    return misfit(MISFITS.notAnObject)
  }
  const readings = Object.entries(value).map(fieldOf)
  return {
    fields: readings.flatMap(({ fields }) => fields),
    misfits: readings.flatMap(({ misfits }) => misfits),
  }
}

export const jsonOf = (value: LacreValue) => JSON.stringify(value, null, VALUE_TEXT.indent)

const toFields = (form: ValueForm, value: LacreValue): ModeSwitch => {
  const { fields, misfits } = fieldsOf(value)
  return misfits.length
    ? { form, problems: misfits.map((message) => ({ place: FormPlace.Json, message })) }
    : { form: { ...form, mode: ValueMode.Fields, fields }, problems: [] }
}

export const switchMode = (form: ValueForm, mode: ValueMode): ModeSwitch => {
  if (form.mode === mode) {
    return { form, problems: [] }
  }
  if (mode === ValueMode.Fields && !form.json.trim()) {
    return { form: { ...form, mode, fields: [] }, problems: [] }
  }
  const reading = readValue(form)
  if (!reading.isValid) {
    return { form, problems: reading.problems }
  }
  return mode === ValueMode.Fields
    ? toFields(form, reading.value)
    : { form: { ...form, mode, json: jsonOf(reading.value) }, problems: [] }
}

const isList = (kind: FieldKind) => kind === FieldKind.List || kind === FieldKind.NumberList

const textForKind = (field: ValueField, kind: FieldKind) => {
  if (kind === FieldKind.Boolean) {
    return VALUE_TEXT.true.test(field.text) ? BooleanText.True : BooleanText.False
  }
  return isList(field.kind)
    ? linesOf(field.text).join(isList(kind) ? VALUE_TEXT.lineJoiner : VALUE_TEXT.textJoiner)
    : field.text
}

export const withKind = (field: ValueField, kind: FieldKind): ValueField => ({
  ...field,
  kind,
  text: textForKind(field, kind),
})
