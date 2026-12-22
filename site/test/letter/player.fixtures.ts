import type { Stage } from '#letter/letter.model.ts'

export const recordedStage = (isStill = false) => {
  const events: string[] = []
  const moves: PromiseWithResolvers<void>[] = []
  const stage: Stage = {
    isStill: () => isStill,
    choose: (ending) => events.push(`choose ${ending}`),
    show: ({ sentence }) => events.push(sentence),
    move: (_frame, stopped) => {
      const moving = Promise.withResolvers<void>()
      stopped.addEventListener('abort', () => moving.resolve())
      moves.push(moving)
      return moving.promise
    },
    finish: (sentence) => events.push(`end: ${sentence}`),
  }
  const settle = () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve)
    })
  const endMove = async () => {
    moves.at(-1)?.resolve()
    await settle()
  }
  return { stage, events, moves, endMove, settle }
}
