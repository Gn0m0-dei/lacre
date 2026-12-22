import { type FrameMotion, type Motion, ScenePart } from './letter.model.ts'

const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)'

const SPRING = 'cubic-bezier(0.2, 0.9, 0.3, 1)'

const PAPER_ABOVE = 'translateY(-88%)'

const REST = 'none'

const shake = (timing: KeyframeEffectOptions): Motion => ({
  part: ScenePart.Envelope,
  keyframes: [
    { transform: 'translateX(0)' },
    { transform: 'translateX(-6px)' },
    { transform: 'translateX(6px)' },
    { transform: 'translateX(0)' },
  ],
  timing: { ...timing, easing: EASE },
})

const arrival: Motion = {
  part: ScenePart.Letter,
  keyframes: [{ transform: 'translateX(-33.333cqw)' }, { transform: 'translateX(0)' }],
  timing: { duration: 1100, easing: EASE, composite: 'add' },
}

const halfFalls = (part: ScenePart): Motion => ({
  part,
  keyframes: [{ transform: REST, offset: 0 }],
  timing: { duration: 420, easing: SPRING },
})

const handTurns = (part: ScenePart, turn: string): Motion => ({
  part,
  keyframes: [{ transform: 'rotate(0deg)' }, { transform: turn }],
  timing: { duration: 1500 },
})

export const WRITES: FrameMotion = {
  duration: 2200,
  motions: [
    {
      part: ScenePart.Paper,
      keyframes: [
        { transform: PAPER_ABOVE, offset: 0 },
        { transform: PAPER_ABOVE, offset: 0.55 },
      ],
      timing: { duration: 2200, easing: EASE },
    },
  ],
}

export const CLOSES: FrameMotion = {
  duration: 1900,
  motions: [
    {
      part: ScenePart.Wax,
      keyframes: [
        { opacity: 0, transform: 'scale(2.4) rotate(-14deg)', offset: 0 },
        { opacity: 1, transform: 'scale(0.92)', offset: 0.7 },
      ],
      timing: { duration: 550, easing: EASE },
    },
  ],
}

export const TRAVELS: FrameMotion = { duration: 3400, motions: [arrival] }

export const OPENS: FrameMotion = {
  duration: 700,
  motions: [
    {
      part: ScenePart.Wax,
      keyframes: [
        { transform: REST },
        { transform: 'translateY(6%) scale(0.96)' },
        { transform: REST },
      ],
      timing: { duration: 250, easing: EASE },
    },
    {
      part: ScenePart.Paper,
      keyframes: [{ transform: REST, offset: 0 }],
      timing: { duration: 700, easing: SPRING },
    },
  ],
}

export const BREAKS: FrameMotion = {
  duration: 420,
  motions: [halfFalls(ScenePart.WaxLeft), halfFalls(ScenePart.WaxRight), shake({ duration: 380 })],
}

export const FADES: FrameMotion = {
  duration: 600,
  motions: [
    {
      part: ScenePart.Letter,
      keyframes: [{ opacity: 1, offset: 0 }],
      timing: { duration: 600, easing: EASE },
    },
  ],
}

export const SCRIBBLES: FrameMotion = {
  duration: 1700,
  motions: [
    {
      part: ScenePart.Scribble,
      keyframes: [{ opacity: 0, transform: 'scale(0.3)', offset: 0 }],
      timing: { duration: 350, easing: EASE },
    },
    shake({ duration: 350, delay: 350 }),
  ],
}

export const TIME_GOES_BY: FrameMotion = {
  duration: 2000,
  motions: [
    handTurns(ScenePart.MinuteHand, 'rotate(1080deg)'),
    handTurns(ScenePart.HourHand, 'rotate(90deg)'),
  ],
}
