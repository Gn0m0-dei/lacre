import { boxOf, textElement } from './dom.adapter.ts'
import { PART_TEXTS } from './parts.config.ts'
import type { TokenPart } from './playground.model.ts'

const partElement = ({ kind, text }: TokenPart) => {
  const part = textElement('span', text)
  part.dataset['part'] = kind
  part.role = 'group'
  part.ariaLabel = PART_TEXTS[kind].label
  return part
}

export const paintToken = (id: string, parts: readonly TokenPart[]) => {
  boxOf(id).replaceChildren(...parts.map(partElement))
}

export const selectToken = (id: string) => {
  getSelection()?.selectAllChildren(boxOf(id))
}
