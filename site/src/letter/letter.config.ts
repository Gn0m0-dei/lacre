import { type Ending, ScenePart } from './letter.model.ts'

export const LETTER_IDS = Object.freeze({
  scene: 'letter-scene',
  middleName: 'letter-middle-name',
  middleRole: 'letter-middle-role',
  paperText: 'letter-paper-text',
  tell: 'letter-tell',
  sentence: 'letter-sentence',
  status: 'letter-status',
  play: 'letter-play',
  endingsTitle: 'letter-endings-title',
})

export const partIdOf = (part: ScenePart) => `letter-part-${part}`

export const endingIdOf = (ending: Ending) => `letter-ending-${ending}`

export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

export const SCENE_IN_VIEW: IntersectionObserverInit = Object.freeze({ threshold: 0.6 })
