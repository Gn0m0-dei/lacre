import { boxOf, controlAt, elementOf, markUsed, memberOf, rowsIn } from './dom.adapter.ts'
import { VALUE_TEXT } from './fields.config.ts'
import { withKind } from './fields.ts'
import { MIN_LIST_LINES, PLAYGROUND_IDS } from './page.config.ts'
import { type Listener, RowPart } from './page.model.ts'
import { placesUsedByKind, removeLabel } from './page.ts'
import { FieldKind, FormPlace, type ValueField } from './playground.model.ts'

const BLANK_FIELD: ValueField = Object.freeze({ name: '', kind: FieldKind.Text, text: '' })

const partOf = (row: ParentNode, name: RowPart) => {
  const part = row.querySelector<HTMLElement>(`[data-row-part='${name}']`)
  if (!part) {
    throw new Error(`The row has no ${name}`)
  }
  return part
}

const kindSelectOf = (row: ParentNode) => {
  const select = row.querySelector('select[data-kind-choice]')
  if (!(select instanceof HTMLSelectElement)) {
    throw new Error('The row has no type')
  }
  return select
}

const nameOf = (row: ParentNode) => controlAt(row, FormPlace.FieldName)

const kindOf = (row: ParentNode) => memberOf(Object.values(FieldKind), kindSelectOf(row).value)

const linkProblem = (row: ParentNode, place: FormPlace) => {
  const problem = row.querySelector(`[data-problem='${place}']`)
  if (problem) {
    problem.id ||= `field-problem-${crypto.randomUUID()}`
    controlAt(row, place).setAttribute('aria-describedby', problem.id)
  }
}

const fitList = (row: HTMLElement) => {
  const control = controlAt(row, FormPlace.FieldText)
  if (control instanceof HTMLTextAreaElement) {
    control.rows = Math.max(MIN_LIST_LINES, control.value.split(VALUE_TEXT.lineJoiner).length)
  }
}

const showValue = (row: HTMLElement, { kind, text }: ValueField) => {
  const template = elementOf(`${PLAYGROUND_IDS.encodeFieldTemplate}-${kind}`, HTMLTemplateElement)
  partOf(row, RowPart.Value).replaceChildren(template.content.cloneNode(true))
  controlAt(row, FormPlace.FieldText).value = text
  linkProblem(row, FormPlace.FieldText)
  fitList(row)
  row.dataset['kind'] = kind
}

const labelRemove = (row: ParentNode) => {
  const button = partOf(row, RowPart.Remove)
  button.ariaLabel = removeLabel(nameOf(row).value)
  button.title = button.ariaLabel
}

const newRow = (field: ValueField) => {
  const { content } = elementOf(PLAYGROUND_IDS.encodeFieldTemplate, HTMLTemplateElement)
  const row = document.importNode(content, true).querySelector<HTMLElement>('[data-field-row]')
  if (!row) {
    throw new Error('The page has no row to copy')
  }
  nameOf(row).value = field.name
  kindSelectOf(row).value = field.kind
  linkProblem(row, FormPlace.FieldName)
  showValue(row, field)
  labelRemove(row)
  return row
}

const listBox = () => boxOf(PLAYGROUND_IDS.encodeFields)

const rowField = (row: HTMLElement, kind: FieldKind): ValueField => ({
  name: nameOf(row).value,
  kind,
  text: controlAt(row, FormPlace.FieldText).value,
})

export const readRows = (): readonly ValueField[] =>
  rowsIn(listBox()).map((row) => rowField(row, kindOf(row)))

export const writeRows = (fields: readonly ValueField[]) => {
  listBox().replaceChildren(...(fields.length ? fields : [BLANK_FIELD]).map(newRow))
}

const addRow = () => {
  const row = newRow(BLANK_FIELD)
  listBox().append(row)
  nameOf(row).focus()
}

const removeRow = (row: HTMLElement) => {
  const rows = rowsIn(listBox())
  const neighbour = rows.at(rows.indexOf(row) + 1) ?? rows.at(rows.indexOf(row) - 1)
  row.remove()
  if (neighbour?.isConnected) {
    partOf(neighbour, RowPart.Remove).focus()
  } else {
    boxOf(PLAYGROUND_IDS.encodeAddField).focus()
  }
}

const rowAround = ({ target }: Event) =>
  target instanceof Element ? target.closest<HTMLElement>('[data-field-row]') : null

export const startRows = (onChange: Listener) => {
  const list = listBox()
  list.addEventListener('input', (event) => {
    const row = rowAround(event)
    if (!row) {
      return
    }
    if (event.target === kindSelectOf(row)) {
      const kind = memberOf(Object.values(FieldKind), row.dataset['kind'])
      const field = withKind(rowField(row, kind), kindOf(row))
      showValue(row, field)
      placesUsedByKind(field).forEach((place) => markUsed(controlAt(row, place)))
    }
    labelRemove(row)
    fitList(row)
  })
  list.addEventListener('click', (event) => {
    const row = rowAround(event)
    if (
      row &&
      event.target instanceof Element &&
      event.target.closest(`[data-row-part='${RowPart.Remove}']`)
    ) {
      removeRow(row)
      onChange()
    }
  })
  boxOf(PLAYGROUND_IDS.encodeAddField).addEventListener('click', addRow)
}
