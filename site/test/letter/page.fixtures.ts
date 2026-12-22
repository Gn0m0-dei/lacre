import { vi } from 'vite-plus/test'
import type { ViewListener } from './page.model.ts'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

const simulatedElement = () =>
  Object.assign(new EventTarget(), {
    textContent: '',
    hidden: false,
    dataset: {},
    attributes: new Map<string, string>(),
    setAttribute(name: string, value: string) {
      this.attributes.set(name, value)
    },
    getAttribute(name: string) {
      return this.attributes.get(name)
    },
    removeAttribute(name: string) {
      this.attributes.delete(name)
    },
    focus() {
      Object.assign(document, { activeElement: this })
    },
    animate: () => {
      const moving = Promise.withResolvers<void>()
      return { finished: moving.promise, cancel: moving.resolve }
    },
  })

export const simulatedPage = (isReduced = false) => {
  const elements = new Map<string, ReturnType<typeof simulatedElement>>()
  const views = new Set<ViewListener>()
  const media = Object.assign(new EventTarget(), { matches: isReduced })
  const page = Object.assign(new EventTarget(), {
    matchMedia: (query: string) => (query === REDUCED_MOTION ? media : { matches: !media.matches }),
  })
  const at = (id: string) => {
    const element = elements.get(id) ?? simulatedElement()
    elements.set(id, element)
    return element
  }
  vi.stubGlobal('window', page)
  vi.stubGlobal('document', { getElementById: at })
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      readonly #seen: ViewListener
      constructor(seen: ViewListener) {
        this.#seen = seen
      }
      observe = () => views.add(this.#seen)
      disconnect = () => views.delete(this.#seen)
    },
  )
  return {
    at,
    click: (id: string, detail = 1) => at(id).dispatchEvent(new CustomEvent('click', { detail })),
    comeIntoView: () => views.forEach((seen) => seen([{ isIntersecting: true }])),
    leave: () => page.dispatchEvent(new Event('pagehide')),
    reduceMotion: () => {
      media.matches = true
      media.dispatchEvent(new Event('change'))
    },
  }
}
