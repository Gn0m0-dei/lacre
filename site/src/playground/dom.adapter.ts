import { problemTextAt } from './page.ts'
import type { Announcer, ElementClass, FormControl, Listener, UseRule } from './page.model.ts'
import { FormPlace, type FormProblem } from './playground.model.ts'
import { PAUSES, PLAYGROUND_IDS } from './page.config.ts'

export const elementOf = <Target extends Element>(id: string, type: ElementClass<Target>) => {
  const element = document.getElementById(id)
  if (!(element instanceof type)) {
    throw new Error(`The page has no element ${id}`)
  }
  return element
}

export const boxOf = (id: string) => elementOf(id, HTMLElement)

export const buttonOf = (id: string) => elementOf(id, HTMLButtonElement)

export const writeText = (id: string, text: string) => {
  boxOf(id).textContent = text
}

export const showOnly = (shown: string, others: readonly string[]) => {
  others.forEach((id) => {
    boxOf(id).hidden = id !== shown
  })
}

export const onClick = (id: string, listener: Listener) => {
  buttonOf(id).addEventListener('click', listener)
}

export const textElement = (tag: string, text: string) => {
  const element = document.createElement(tag)
  element.textContent = text
  return element
}

export const memberOf = <Member extends string>(members: readonly Member[], text?: string) => {
  const member = members.find((candidate) => candidate === text)
  if (!member) {
    throw new Error(`The page has no option ${text}`)
  }
  return member
}

export const controlsIn = (root: ParentNode): readonly FormControl[] =>
  [...root.querySelectorAll('[data-place]')].flatMap((element) =>
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
      ? [element]
      : [],
  )

export const placeOf = ({ dataset }: FormControl) =>
  memberOf(Object.values(FormPlace), dataset['place'])

export const controlAt = (root: ParentNode, place: FormPlace) => {
  const control = controlsIn(root).find((candidate) => placeOf(candidate) === place)
  if (!control) {
    throw new Error(`The page has no field ${place}`)
  }
  return control
}

export const rowsIn = (section: ParentNode) => [
  ...section.querySelectorAll<HTMLElement>('[data-field-row]'),
]

export const markUsed = (control: FormControl) => {
  control.dataset['used'] = ''
}

export const forgetUse = (section: ParentNode) => {
  controlsIn(section).forEach(({ dataset }) => {
    delete dataset['used']
  })
}

export const showProblems = (section: HTMLElement, problems: readonly FormProblem[]) => {
  const rows = rowsIn(section)
  return controlsIn(section).flatMap((control) => {
    const place = placeOf(control)
    const row = control.closest<HTMLElement>('[data-field-row]')
    const fieldIndex = row ? rows.indexOf(row) : -1
    const isUsed = control.dataset['used'] !== undefined
    const text = isUsed ? problemTextAt({ problems, place, fieldIndex }) : ''
    const problem = (row ?? section).querySelector(`[data-problem='${place}']`)
    if (problem) {
      problem.textContent = text
    }
    control.setAttribute('aria-invalid', String(text !== ''))
    return text ? [text] : []
  })
}

export const pressOnly = (groupId: string, pressed: string) => {
  boxOf(groupId)
    .querySelectorAll<HTMLElement>('[data-view]')
    .forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset['view'] === pressed))
    })
}

export const onUse = (section: HTMLElement, isWorthMarking: UseRule, listener: Listener) => {
  const timers = new Map<FormControl, ReturnType<typeof setTimeout>>()
  const use = (control: FormControl) => {
    clearTimeout(timers.get(control))
    timers.delete(control)
    if (control.isConnected && control.dataset['used'] === undefined && isWorthMarking(control)) {
      markUsed(control)
      listener()
    }
  }
  const controlOf = ({ target }: Event) =>
    controlsIn(section).filter((control) => control === target)
  section.addEventListener('input', (event) => {
    controlOf(event).forEach((control) => {
      clearTimeout(timers.get(control))
      timers.set(
        control,
        setTimeout(() => use(control), PAUSES.problemMilliseconds),
      )
    })
  })
  section.addEventListener('focusout', (event) => {
    controlOf(event).forEach(use)
  })
}

export const createAnnouncer = (): Announcer => {
  const status = boxOf(PLAYGROUND_IDS.status)
  const latest = { timer: setTimeout(() => {}) }
  const hush = () => {
    clearTimeout(latest.timer)
    status.textContent = ''
  }
  const say = (text: string) => {
    clearTimeout(latest.timer)
    latest.timer = setTimeout(() => {
      if (status.textContent !== text) {
        status.textContent = text
      }
    }, PAUSES.announceMilliseconds)
  }
  return { say, hush }
}
