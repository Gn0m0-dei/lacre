import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { endingIdOf, LETTER_IDS } from '#letter/letter.config.ts'
import { Ending } from '#letter/letter.model.ts'
import { startLetter } from '#letter/stage.adapter.ts'
import { LETTER_TEXT, STORIES } from '#letter/story.config.ts'
import { simulatedPage } from './page.fixtures.ts'

const { sentence, status, play } = LETTER_IDS

const endOf = (ending: Ending) => STORIES[ending].end.sentence

const startedPage = (isReduced = false) => {
  const page = simulatedPage(isReduced)
  startLetter()
  return { ...page, textOf: (id: string) => page.at(id).textContent }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('startLetter', () => {
  it('shows the first ending at load with reduced motion, readable and with no announcement', () => {
    const { at, textOf } = startedPage(true)

    expect([textOf(sentence), textOf(status)]).toStrictEqual([endOf(Ending.Arrives), ''])
    expect(at(sentence).attributes.has('aria-hidden')).toBe(false)
    expect(at(play).hidden).toBe(true)
  })

  it('ends the story when reduced motion comes on, and keeps the focus on the chosen ending', () => {
    const { at, click, reduceMotion, textOf } = startedPage()
    click(endingIdOf(Ending.Late))
    at(play).focus()
    reduceMotion()

    expect(textOf(sentence)).toBe(endOf(Ending.Late))
    expect(document.activeElement).toBe(at(endingIdOf(Ending.Late)))
    expect(at(play).hidden).toBe(true)
  })

  it('tells the end in the status when it is skipped, and ignores the second click of a double one', () => {
    const { at, click, textOf } = startedPage()
    click(endingIdOf(Ending.Fake))
    expect([textOf(status), textOf(play)]).toStrictEqual(['', LETTER_TEXT.skip.label])
    click(play)
    click(play, 2)

    expect([textOf(status), textOf(play)]).toStrictEqual([
      endOf(Ending.Fake),
      LETTER_TEXT.playAgain.label,
    ])
    expect(at(play).attributes.get('aria-label')).toBe(LETTER_TEXT.playAgain.name)
  })

  it('plays by itself the first time it comes into view, and only then', () => {
    const { click, comeIntoView, textOf } = startedPage()
    comeIntoView()
    expect(textOf(play)).toBe(LETTER_TEXT.skip.label)
    click(play)
    comeIntoView()

    expect(textOf(play)).toBe(LETTER_TEXT.playAgain.label)
  })

  it('stops when the reader leaves the page', () => {
    const { click, leave, textOf } = startedPage()
    click(endingIdOf(Ending.Changed))
    leave()

    expect(textOf(sentence)).toBe(endOf(Ending.Changed))
  })

  it('names its button with the text it shows and what it acts on', () => {
    const actions = [LETTER_TEXT.skip, LETTER_TEXT.playAgain]

    expect(actions.filter(({ label, name }) => !name.startsWith(`${label} `))).toStrictEqual([])
  })
})
