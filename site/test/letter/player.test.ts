import { describe, expect, it } from 'vite-plus/test'
import { Ending } from '#letter/letter.model.ts'
import { createPlayer } from '#letter/player.ts'
import { STORIES } from '#letter/story.config.ts'
import { recordedStage } from './player.fixtures.ts'

const endingOf = (ending: Ending) => {
  const { sentence } = STORIES[ending].end
  return [sentence, `end: ${sentence}`]
}

const wayOf = (ending: Ending) => STORIES[ending].way.map(({ sentence }) => sentence)

describe('createPlayer', () => {
  it.each(Object.values(Ending))(
    'shows the frames of %s one after another, and ends once',
    async (ending) => {
      const { stage, events, endMove } = recordedStage()
      createPlayer(stage).choose(ending)

      await [...wayOf(ending), ending].reduce((played) => played.then(endMove), Promise.resolve())

      expect(events).toStrictEqual([`choose ${ending}`, ...wayOf(ending), ...endingOf(ending)])
    },
  )

  it('shows no frame before the one that plays has finished', async () => {
    const { stage, events, settle } = recordedStage()
    createPlayer(stage).choose(Ending.Arrives)
    await settle()

    expect(events).toStrictEqual(['choose arrives', ...wayOf(Ending.Arrives).slice(0, 1)])
  })

  it('skips to the end, with no late frame', async () => {
    const { stage, events, endMove } = recordedStage()
    const player = createPlayer(stage)
    player.choose(Ending.Changed)
    await endMove()
    player.playOrSkip()
    await endMove()

    expect(events).toStrictEqual([
      'choose changed',
      ...wayOf(Ending.Changed).slice(0, 2),
      ...endingOf(Ending.Changed),
    ])
  })

  it('plays the same ending again after its end', async () => {
    const { stage, events, settle } = recordedStage()
    const player = createPlayer(stage)
    player.choose(Ending.Late)
    player.skip()
    events.length = 0
    player.playOrSkip()
    await settle()

    expect(events).toStrictEqual(wayOf(Ending.Late).slice(0, 1))
  })

  it('leaves the ending that plays when another one is chosen', async () => {
    const { stage, events, moves, endMove, settle } = recordedStage()
    const player = createPlayer(stage)
    player.choose(Ending.Arrives)
    await endMove()
    events.length = 0
    player.choose(Ending.Fake)
    moves.forEach(({ resolve }) => resolve())
    await settle()

    expect(events).toStrictEqual(['choose fake', ...wayOf(Ending.Fake).slice(0, 2)])
  })

  it('tells the end once when it is skipped after it has ended', () => {
    const { stage, events } = recordedStage()
    const player = createPlayer(stage)
    player.choose(Ending.Fake)
    player.skip()
    player.skip()

    expect(events.filter((event) => event.startsWith('end: '))).toHaveLength(1)
  })

  it('shows only the end to a reader who asks for reduced motion', async () => {
    const { stage, events, moves, settle } = recordedStage(true)
    createPlayer(stage).choose(Ending.Late)
    await settle()

    expect(events).toStrictEqual(['choose late', ...endingOf(Ending.Late)])
    expect(moves).toStrictEqual([])
  })
})
