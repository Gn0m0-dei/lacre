import { describe, expect, it } from 'vite-plus/test'
import { Ending, type Frame, Tone } from '#letter/letter.model.ts'
import { LETTER_TEXT, LONGEST_SENTENCE, STORIES } from '#letter/story.config.ts'
import { STORY_CASES } from './story.fixtures.ts'

const COMPOSITED = ['transform', 'opacity', 'offset']

const pictureOf = ({ state, motions }: Frame) => ({
  ...state,
  moving: motions.map(({ part }) => part),
})

const framesOf = ({ way, end }: (typeof STORIES)[keyof typeof STORIES]) => [...way, end]

const allFrames = Object.values(STORIES).flatMap(framesOf)

describe('the stories of the letter', () => {
  it.each(STORY_CASES)('draw and move each step of $ending', ({ ending, pictures }) => {
    expect(framesOf(STORIES[ending]).map(pictureOf)).toStrictEqual(pictures)
  })

  it.each(STORY_CASES)('say what the server gets when it is $ending', ({ ending, tone, says }) => {
    const { way, end } = STORIES[ending]

    expect(end.sentence).toMatch(says)
    expect(end.tone).toBe(tone)
    expect(way.filter((frame) => frame.tone !== Tone.Neutral)).toStrictEqual([])
  })

  it.each(STORY_CASES)('write on the paper of $ending what its author put there', (story) => {
    expect(STORIES[story.ending].paper).toBe(story.paper)
  })

  it('say that your server keeps no copy each time a letter leaves it', () => {
    const silent = Object.values(Ending).filter(
      (ending) =>
        !STORIES[ending].way.some(({ sentence }) =>
          sentence.endsWith('Your server keeps no copy.'),
        ),
    )

    expect(silent).toStrictEqual([Ending.Fake])
  })

  it.each(STORY_CASES)('name who is in the middle when it is $ending', ({ ending, middle }) => {
    expect(STORIES[ending].middle).toStrictEqual(middle)
  })

  it('keep the letter in the browser of the visitor, closed, and open it only on the server', () => {
    const [, , kept = '', opened = ''] = STORIES[Ending.Arrives].way.map(({ sentence }) => sentence)

    expect(kept).toMatch(
      /visitor's browser keeps it in its link.*cannot look inside.*keeps no copy/,
    )
    expect(opened).toMatch(/visitor opens the link.*goes back to your server, which looks/)
    expect(allFrames.filter(({ sentence }) => /passphrase|browser opens/.test(sentence))).toEqual(
      [],
    )
  })

  it('reserve the space of the longest sentence, the one before any script included', () => {
    const sentences = [LETTER_TEXT.closed, ...allFrames.map(({ sentence }) => sentence)]

    expect(sentences).toContain(LONGEST_SENTENCE)
    expect(Math.max(...sentences.map(({ length }) => length))).toBe(LONGEST_SENTENCE.length)
  })

  it('move and fade, and change nothing that needs a new layout', () => {
    const properties = allFrames.flatMap(({ motions }) =>
      motions.flatMap(({ keyframes }) => keyframes.flatMap(Object.keys)),
    )

    expect(properties.length).toBeGreaterThan(0)
    expect(properties.filter((property) => !COMPOSITED.includes(property))).toStrictEqual([])
  })

  it('show each frame for as long as it moves, or longer', () => {
    const cutShort = allFrames.filter(({ duration, motions }) =>
      motions.some(({ timing }) => Number(timing.duration) + (timing.delay ?? 0) > duration),
    )

    expect(cutShort).toStrictEqual([])
  })
})
