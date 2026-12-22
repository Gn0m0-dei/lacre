import {
  Ending,
  type Frame,
  type FrameMotion,
  PaperPlace,
  type Place,
  type SceneState,
  Station,
  type Story,
  Tone,
  WaxState,
} from './letter.model.ts'
import {
  BREAKS,
  CLOSES,
  FADES,
  OPENS,
  SCRIBBLES,
  TIME_GOES_BY,
  TRAVELS,
  WRITES,
} from './motion.config.ts'

export const LETTER_TEXT = Object.freeze({
  closed:
    'Your server closes the letter with wax. The browser keeps it, but only your server can open it.',
  endingsTitle: 'What happens on the way?',
  skip: { label: 'Skip', name: 'Skip the story of the letter' },
  playAgain: { label: 'Play again', name: 'Play again the story of the letter' },
})

export const MAKER: Place = { name: 'Your server', role: 'makes the link' }

export const OPENER: Place = { ...MAKER, role: 'opens the link' }

const FILTERS = Object.freeze(['status: active', 'page: 3'])

const PAPER = FILTERS.join('\n')

const FAKE_PAPER = 'status: all\npage: 1'

const FAKE_SENTENCE = 'Somebody writes a letter of their own. They do not have your wax.'

export const CLOSED: SceneState = {
  station: Station.Server,
  paper: PaperPlace.Inside,
  wax: WaxState.Whole,
  isScribbled: false,
  isFaded: false,
}

const OPEN: SceneState = { ...CLOSED, wax: WaxState.Absent }

const ON_THE_WAY: SceneState = { ...CLOSED, station: Station.Way }

const ARRIVED: SceneState = { ...CLOSED, station: Station.ServerAgain }

const step = (state: SceneState, motion: FrameMotion, sentence: string): Frame => ({
  ...motion,
  state,
  sentence,
  tone: Tone.Neutral,
})

const rejected = (state: SceneState, motion: FrameMotion, reason: string): Frame => ({
  ...step(state, motion, `${reason} Your server reads nothing.`),
  tone: Tone.Bad,
})

const checked = (state: SceneState, sender: string) =>
  step(state, TRAVELS, `${sender} The letter goes back to your server, which looks at the wax.`)

const VISITOR_OPENS = 'The visitor opens the link.'

const SENT: readonly Frame[] = [
  step(OPEN, WRITES, 'The visitor chose some filters. Your server puts them in a letter.'),
  step(CLOSED, CLOSES, 'It closes the letter with wax. Only your server has this wax.'),
]

const LEAVES = step(ON_THE_WAY, TRAVELS, 'The letter leaves in a link. Your server keeps no copy.')

export const STORIES: Readonly<Record<Ending, Story>> = Object.freeze({
  [Ending.Arrives]: {
    label: 'Nothing, it arrives',
    icon: 'M5 5.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM3.5 7l8.5 6.5L20.5 7',
    middle: { name: 'The browser', role: 'keeps the link, cannot read it' },
    paper: PAPER,
    way: [
      ...SENT,
      step(
        ON_THE_WAY,
        TRAVELS,
        "The visitor's browser keeps it in its link and cannot look inside. Your server keeps no copy.",
      ),
      checked(ARRIVED, VISITOR_OPENS),
    ],
    end: {
      ...step(
        { ...ARRIVED, paper: PaperPlace.Outside },
        OPENS,
        `The wax is not broken. Your server opens the letter, reads ${FILTERS.join(', ').replaceAll(': ', ':\u00a0')}, and can trust it.`,
      ),
      tone: Tone.Good,
    },
  },
  [Ending.Changed]: {
    label: 'Somebody changes it',
    icon: 'm4 20 1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z',
    middle: { name: 'Somebody', role: 'changes the link' },
    paper: PAPER,
    way: [
      ...SENT,
      LEAVES,
      step(
        { ...ON_THE_WAY, isScribbled: true },
        SCRIBBLES,
        'Somebody changes one character of the link.',
      ),
      checked({ ...ARRIVED, isScribbled: true }, 'Somebody opens the link.'),
    ],
    end: rejected(
      { ...ARRIVED, isScribbled: true, wax: WaxState.Broken },
      BREAKS,
      'Somebody changed it, so the wax breaks.',
    ),
  },
  [Ending.Fake]: {
    label: 'Somebody makes a fake one',
    icon: 'M4 15a4 4 0 1 0 8 0a4 4 0 1 0-8 0M11 12l8-8M16 7l3 3',
    middle: { name: 'Somebody', role: 'makes a fake link' },
    paper: FAKE_PAPER,
    way: [
      step({ ...OPEN, station: Station.Way }, WRITES, FAKE_SENTENCE),
      step(ON_THE_WAY, CLOSES, FAKE_SENTENCE),
      step(ARRIVED, TRAVELS, 'The fake letter goes to your server, which looks at the wax.'),
    ],
    end: rejected({ ...ARRIVED, wax: WaxState.Broken }, BREAKS, 'This is not your wax.'),
  },
  [Ending.Late]: {
    label: 'It arrives too late',
    icon: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3.5 2',
    middle: { name: 'Time goes by', role: 'the link gets old' },
    paper: PAPER,
    way: [
      ...SENT,
      LEAVES,
      step(ON_THE_WAY, TIME_GOES_BY, 'This letter works for one hour. Three hours go by.'),
      checked(ARRIVED, VISITOR_OPENS),
    ],
    end: rejected({ ...ARRIVED, isFaded: true }, FADES, 'Nobody touched it, but its time is over.'),
  },
})

export const LONGEST_SENTENCE = Object.values(STORIES)
  .flatMap(({ way, end }) => [...way, end])
  .map(({ sentence }) => sentence)
  .concat(LETTER_TEXT.closed)
  .reduce((longest, sentence) => (sentence.length > longest.length ? sentence : longest))
