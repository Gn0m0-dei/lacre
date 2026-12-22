export enum Ending {
  Arrives = 'arrives',
  Changed = 'changed',
  Fake = 'fake',
  Late = 'late',
}

export enum Station {
  Server = 'server',
  Way = 'way',
  ServerAgain = 'server-again',
}

export enum PaperPlace {
  Inside = 'inside',
  Outside = 'outside',
}

export enum WaxState {
  Absent = 'absent',
  Whole = 'whole',
  Broken = 'broken',
}

export enum Tone {
  Neutral = 'neutral',
  Good = 'good',
  Bad = 'bad',
}

export enum ScenePart {
  Letter = 'letter',
  Envelope = 'envelope',
  Paper = 'paper',
  Scribble = 'scribble',
  Wax = 'wax',
  WaxLeft = 'wax-left',
  WaxRight = 'wax-right',
  HourHand = 'hour-hand',
  MinuteHand = 'minute-hand',
}

export interface SceneState {
  readonly station: Station
  readonly paper: PaperPlace
  readonly wax: WaxState
  readonly isScribbled: boolean
  readonly isFaded: boolean
}

export interface Motion {
  readonly part: ScenePart
  readonly keyframes: readonly Keyframe[]
  readonly timing: KeyframeEffectOptions
}

export interface FrameMotion {
  readonly duration: number
  readonly motions: readonly Motion[]
}

export interface Frame extends FrameMotion {
  readonly state: SceneState
  readonly sentence: string
  readonly tone: Tone
}

export interface Place {
  readonly name: string
  readonly role: string
}

export interface Action {
  readonly label: string
  readonly name: string
}

export interface Story {
  readonly label: string
  readonly icon: string
  readonly middle: Place
  readonly paper: string
  readonly way: readonly Frame[]
  readonly end: Frame
}

export interface Stage {
  readonly isStill: () => boolean
  readonly choose: (ending: Ending) => void
  readonly show: (frame: Frame) => void
  readonly move: (frame: Frame, stopped: AbortSignal) => Promise<void>
  readonly finish: (sentence: string) => void
}

export interface Player {
  readonly choose: (ending: Ending) => void
  readonly playOrSkip: () => void
  readonly skip: () => void
}
