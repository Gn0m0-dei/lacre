import { describe, expect, it } from 'vite-plus/test'
import { EXAMPLE_VALUE } from '#playground/fields.config.ts'
import { fieldsOf, readValue, switchMode, withKind } from '#playground/fields.ts'
import { FieldKind, FormPlace, type ValueForm, ValueMode } from '#playground/playground.model.ts'
import {
  DISTINCT_NAMES_JSON,
  FIELD_CASES,
  FIELD_PROBLEM_CASES,
  JSON_PROBLEM_CASES,
  KIND_CASES,
  LOOSE_NUMBER_CASES,
  MISFIT_CASES,
  nestedJson,
  textField,
} from './fields.fixtures.ts'

const formWith = (change: Partial<ValueForm>): ValueForm => ({
  mode: ValueMode.Fields,
  fields: [],
  json: '',
  ...change,
})

const jsonForm = (json: string) => formWith({ mode: ValueMode.Json, json })

describe('readValue with fields', () => {
  it.each([...FIELD_CASES, ...LOOSE_NUMBER_CASES])('reads $title', ({ field, value }) => {
    expect(readValue(formWith({ fields: [field] }))).toStrictEqual({ isValid: true, value })
  })

  it('reads a number with spaces around it', () => {
    const fields = [{ name: 'page', kind: FieldKind.Number, text: ' 20 ' }]

    expect(readValue(formWith({ fields }))).toStrictEqual({ isValid: true, value: { page: 20 } })
  })

  it('reads the example', () => {
    expect(readValue(EXAMPLE_VALUE)).toStrictEqual({
      isValid: true,
      value: { status: ['active', 'pending'], minPrice: 20, search: 'lamp', page: 3 },
    })
  })

  it('leaves out a row that nobody has filled in', () => {
    const fields = [textField('', ''), textField('search', 'lamp')]

    expect(readValue(formWith({ fields }))).toStrictEqual({
      isValid: true,
      value: { search: 'lamp' },
    })
  })

  it.each(FIELD_PROBLEM_CASES)('names $title at its field', ({ fields, problem }) => {
    expect(readValue(formWith({ fields }))).toStrictEqual({ isValid: false, problems: [problem] })
  })

  it('names every mistake at once', () => {
    const fields = [textField('', 'lamp'), { name: 'page', kind: FieldKind.Number, text: 'x' }]

    expect(readValue(formWith({ fields }))).toMatchObject({
      problems: [
        { place: FormPlace.FieldName, fieldIndex: 0 },
        { place: FormPlace.FieldText, fieldIndex: 1 },
      ],
    })
  })
})

describe('readValue with JSON', () => {
  it('reads any value, with objects inside', () => {
    expect(readValue(jsonForm(' { "price": { "from": 1.5 }, "ids": [1, null] }\n'))).toStrictEqual({
      isValid: true,
      value: { price: { from: 1.5 }, ids: [1, null] },
    })
  })

  it.each(DISTINCT_NAMES_JSON)('sees no repeated name in %s', (json) => {
    expect(readValue(jsonForm(json))).toHaveProperty('isValid', true)
  })

  it('reads 64 levels', () => {
    expect(readValue(jsonForm(nestedJson(64)))).toMatchObject({ isValid: true })
  })

  it.each(JSON_PROBLEM_CASES)('explains $title', ({ json, message }) => {
    expect(readValue(jsonForm(json))).toStrictEqual({
      isValid: false,
      problems: [{ place: FormPlace.Json, message }],
    })
  })
})

describe('fieldsOf', () => {
  it.each(FIELD_CASES)('gives back $title', ({ field, value }) => {
    expect(fieldsOf(value)).toStrictEqual({ fields: [field], misfits: [] })
  })

  it.each(MISFIT_CASES)('says that $title does not fit', ({ value, misfits }) => {
    expect(fieldsOf(value).misfits).toStrictEqual(misfits)
  })
})

describe('switchMode', () => {
  it('writes the fields as JSON that is easy to read', () => {
    const { form, problems } = switchMode(EXAMPLE_VALUE, ValueMode.Json)

    expect(problems).toStrictEqual([])
    expect(form.mode).toBe(ValueMode.Json)
    expect(form.json).toBe(
      '{\n  "status": [\n    "active",\n    "pending"\n  ],\n  "minPrice": 20,\n  "search": "lamp",\n  "page": 3\n}',
    )
  })

  it('comes back to the same fields', () => {
    const { form } = switchMode(EXAMPLE_VALUE, ValueMode.Json)
    const back = switchMode({ ...form, fields: [] }, ValueMode.Fields)

    expect(back.problems).toStrictEqual([])
    expect(back.form.mode).toBe(ValueMode.Fields)
    expect(back.form.fields).toStrictEqual(EXAMPLE_VALUE.fields)
  })

  it('stays as JSON and says why when the value does not fit in fields', () => {
    const form = jsonForm('{ "price": { "from": 20 } }')

    expect(switchMode(form, ValueMode.Fields)).toStrictEqual({
      form,
      problems: [
        {
          place: FormPlace.Json,
          message: '“price” has other fields inside, so this value stays as JSON.',
        },
      ],
    })
  })

  it('stays as fields and names the mistake when a field has one', () => {
    const form = formWith({ fields: [textField('', 'lamp')] })

    expect(switchMode(form, ValueMode.Json)).toStrictEqual({
      form,
      problems: [{ place: FormPlace.FieldName, message: 'Give this field a name.', fieldIndex: 0 }],
    })
  })

  it('goes from empty JSON to no fields', () => {
    expect(switchMode(jsonForm(' '), ValueMode.Fields)).toStrictEqual({
      form: { mode: ValueMode.Fields, fields: [], json: ' ' },
      problems: [],
    })
  })

  it('changes nothing when the mode is the same', () => {
    const form = jsonForm('{ broken')

    expect(switchMode(form, ValueMode.Json)).toStrictEqual({ form, problems: [] })
  })
})

describe('withKind', () => {
  it.each(KIND_CASES)('changes $title', ({ from, to }) => {
    expect(withKind(from, to.kind)).toStrictEqual(to)
  })
})
