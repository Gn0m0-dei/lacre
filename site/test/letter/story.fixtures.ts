import { Ending, PaperPlace, ScenePart, Station, Tone, WaxState } from '#letter/letter.model.ts'
import type { FramePicture, StoryCase } from './story.model.ts'

const PAPER = 'status: active\npage: 3'

const WRITTEN: FramePicture = {
  station: Station.Server,
  paper: PaperPlace.Inside,
  wax: WaxState.Absent,
  isScribbled: false,
  isFaded: false,
  moving: [ScenePart.Paper],
}

const CLOSED: FramePicture = { ...WRITTEN, wax: WaxState.Whole, moving: [ScenePart.Wax] }

const TRAVELS: FramePicture = { ...CLOSED, station: Station.Way, moving: [ScenePart.Letter] }

const CHECKED: FramePicture = { ...TRAVELS, station: Station.ServerAgain }

const BROKEN: FramePicture = {
  ...CHECKED,
  wax: WaxState.Broken,
  moving: [ScenePart.WaxLeft, ScenePart.WaxRight, ScenePart.Envelope],
}

export const STORY_CASES: readonly StoryCase[] = [
  {
    ending: Ending.Arrives,
    paper: PAPER,
    pictures: [
      WRITTEN,
      CLOSED,
      TRAVELS,
      CHECKED,
      { ...CHECKED, paper: PaperPlace.Outside, moving: [ScenePart.Wax, ScenePart.Paper] },
    ],
    tone: Tone.Good,
    middle: { name: 'The browser', role: 'keeps the link, cannot read it' },
    says: /reads status:\sactive, page:\s3/,
  },
  {
    ending: Ending.Changed,
    paper: PAPER,
    pictures: [
      WRITTEN,
      CLOSED,
      TRAVELS,
      { ...TRAVELS, isScribbled: true, moving: [ScenePart.Scribble, ScenePart.Envelope] },
      { ...CHECKED, isScribbled: true },
      { ...BROKEN, isScribbled: true },
    ],
    tone: Tone.Bad,
    middle: { name: 'Somebody', role: 'changes the link' },
    says: /changed it.*reads nothing/,
  },
  {
    ending: Ending.Fake,
    paper: 'status: all\npage: 1',
    pictures: [
      { ...WRITTEN, station: Station.Way },
      { ...CLOSED, station: Station.Way },
      CHECKED,
      BROKEN,
    ],
    tone: Tone.Bad,
    middle: { name: 'Somebody', role: 'makes a fake link' },
    says: /not your wax.*reads nothing/,
  },
  {
    ending: Ending.Late,
    paper: PAPER,
    pictures: [
      WRITTEN,
      CLOSED,
      TRAVELS,
      { ...TRAVELS, moving: [ScenePart.MinuteHand, ScenePart.HourHand] },
      CHECKED,
      { ...CHECKED, isFaded: true },
    ],
    tone: Tone.Bad,
    middle: { name: 'Time goes by', role: 'the link gets old' },
    says: /time is over.*reads nothing/,
  },
]
