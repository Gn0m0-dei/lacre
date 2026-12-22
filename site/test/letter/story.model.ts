import type { Ending, Place, SceneState, ScenePart, Tone } from '#letter/letter.model.ts'

export interface FramePicture extends SceneState {
  readonly moving: readonly ScenePart[]
}

export interface StoryCase {
  readonly ending: Ending
  readonly pictures: readonly FramePicture[]
  readonly paper: string
  readonly tone: Tone
  readonly middle: Place
  readonly says: RegExp
}
