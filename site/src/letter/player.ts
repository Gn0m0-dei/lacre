import { Ending, type Frame, type Player, type Stage } from './letter.model.ts'
import { STORIES } from './story.config.ts'

export const createPlayer = (stage: Stage): Player => {
  const current = { ending: Ending.Arrives, run: new AbortController(), isPlaying: false }

  const finish = ({ sentence }: Frame) => {
    current.isPlaying = false
    stage.finish(sentence)
  }

  const skip = () => {
    if (current.isPlaying) {
      const { end } = STORIES[current.ending]
      current.run.abort()
      stage.show(end)
      finish(end)
    }
  }

  const playFrames = async (
    [frame, ...rest]: readonly Frame[],
    stopped: AbortSignal,
  ): Promise<void> => {
    if (frame && !stopped.aborted) {
      stage.show(frame)
      await stage.move(frame, stopped)
      await playFrames(rest, stopped)
    }
  }

  const play = async () => {
    const { way, end } = STORIES[current.ending]
    const run = new AbortController()
    current.run.abort()
    current.run = run
    current.isPlaying = true
    if (stage.isStill()) {
      skip()
      return
    }
    await playFrames([...way, end], run.signal)
    if (!run.signal.aborted) {
      finish(end)
    }
  }

  const choose = (ending: Ending) => {
    current.ending = ending
    stage.choose(ending)
    void play()
  }

  const playOrSkip = () => {
    if (current.isPlaying) {
      skip()
    } else {
      void play()
    }
  }

  return { choose, playOrSkip, skip }
}
