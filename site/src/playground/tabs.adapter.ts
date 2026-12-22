import { boxOf, buttonOf } from './dom.adapter.ts'
import { panelIdOf, tabIdOf } from './page.config.ts'
import { type ChooseSection, SectionName, type SectionTabs } from './page.model.ts'

const names = Object.values(SectionName)

const show = (shown: SectionName) => {
  names.forEach((name) => {
    const tab = buttonOf(tabIdOf(name))
    tab.ariaSelected = String(name === shown)
    tab.tabIndex = name === shown ? 0 : -1
    boxOf(panelIdOf(name)).hidden = name !== shown
  })
  buttonOf(tabIdOf(shown)).focus()
}

const nextTo = (name: SectionName, step: number) =>
  names.at((names.indexOf(name) + step) % names.length)

const targetOf = ({ key, altKey, ctrlKey, metaKey }: KeyboardEvent, name: SectionName) => {
  if (altKey || ctrlKey || metaKey) {
    return undefined
  }
  const targets = new Map([
    ['ArrowRight', nextTo(name, 1)],
    ['ArrowLeft', nextTo(name, -1)],
    ['Home', names.at(0)],
    ['End', names.at(-1)],
  ])
  return targets.get(key)
}

export const startTabs = (onChoose: ChooseSection): SectionTabs => {
  const choose = (name: SectionName) => {
    show(name)
    onChoose(name)
  }
  names.forEach((name) => {
    const tab = buttonOf(tabIdOf(name))
    tab.addEventListener('click', () => choose(name))
    tab.addEventListener('keydown', (event) => {
      const target = targetOf(event, name)
      if (target) {
        event.preventDefault()
        choose(target)
      }
    })
  })
  return { show }
}
