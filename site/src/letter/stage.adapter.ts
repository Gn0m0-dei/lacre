import { endingIdOf, LETTER_IDS, partIdOf, REDUCED_MOTION, SCENE_IN_VIEW } from './letter.config.ts'
import { type Action, Ending, type Frame, type Stage } from './letter.model.ts'
import { createPlayer } from './player.ts'
import { LETTER_TEXT, STORIES } from './story.config.ts'

const elementOf = (id: string) => {
  const element = document.getElementById(id)
  if (!element) {
    throw new Error(`The page has no element ${id}`)
  }
  return element
}

const writeText = (id: string, text: string) => {
  elementOf(id).textContent = text
}

const offer = ({ label, name }: Action) => {
  writeText(LETTER_IDS.play, label)
  elementOf(LETTER_IDS.play).setAttribute('aria-label', name)
}

const choose = (chosen: Ending) => {
  const { middle, paper } = STORIES[chosen]
  Object.values(Ending).forEach((ending) => {
    elementOf(endingIdOf(ending)).setAttribute('aria-pressed', String(ending === chosen))
  })
  elementOf(LETTER_IDS.scene).dataset['ending'] = chosen
  writeText(LETTER_IDS.middleName, middle.name)
  writeText(LETTER_IDS.middleRole, middle.role)
  writeText(LETTER_IDS.paperText, paper)
}

const show = ({ state, sentence, tone }: Frame) => {
  Object.assign(elementOf(LETTER_IDS.scene).dataset, {
    station: state.station,
    paper: state.paper,
    wax: state.wax,
    scribbled: String(state.isScribbled),
    faded: String(state.isFaded),
  })
  elementOf(LETTER_IDS.tell).dataset['tone'] = tone
  elementOf(LETTER_IDS.sentence).setAttribute('aria-hidden', 'true')
  writeText(LETTER_IDS.sentence, sentence)
  writeText(LETTER_IDS.status, '')
  offer(LETTER_TEXT.skip)
}

const move = async ({ motions, duration }: Frame, stopped: AbortSignal) => {
  const pause = elementOf(LETTER_IDS.scene).animate([], { duration })
  const playing = [
    pause,
    ...motions.map(({ part, keyframes, timing }) =>
      elementOf(partIdOf(part)).animate([...keyframes], timing),
    ),
  ]
  stopped.addEventListener('abort', () => playing.forEach((animation) => animation.cancel()), {
    once: true,
  })
  await Promise.allSettled([pause.finished])
}

const finish = (sentence: string) => {
  writeText(LETTER_IDS.status, sentence)
  offer(LETTER_TEXT.playAgain)
}

const showQuietly = (frame: Frame) => {
  show(frame)
  offer(LETTER_TEXT.playAgain)
  elementOf(LETTER_IDS.sentence).removeAttribute('aria-hidden')
}

const stage: Stage = {
  isStill: () => window.matchMedia(REDUCED_MOTION).matches,
  choose,
  show,
  move,
  finish,
}

const placePlayButton = () => {
  const playButton = elementOf(LETTER_IDS.play)
  if (stage.isStill() && document.activeElement === playButton) {
    Object.values(Ending)
      .map((ending) => elementOf(endingIdOf(ending)))
      .find((button) => button.getAttribute('aria-pressed') === 'true')
      ?.focus()
  }
  playButton.hidden = stage.isStill()
}

export const startLetter = () => {
  const player = createPlayer(stage)
  const playFirst = () => {
    if (stage.isStill()) {
      firstView.disconnect()
      showQuietly(STORIES[Ending.Arrives].end)
    } else {
      choosing(Ending.Arrives)
    }
  }
  const firstView = new IntersectionObserver((entries) => {
    if (entries.some(({ isIntersecting }) => isIntersecting)) {
      playFirst()
    }
  }, SCENE_IN_VIEW)
  const choosing = (ending: Ending) => {
    firstView.disconnect()
    player.choose(ending)
  }
  Object.values(Ending).forEach((ending) =>
    elementOf(endingIdOf(ending)).addEventListener('click', () => choosing(ending)),
  )
  elementOf(LETTER_IDS.play).addEventListener('click', ({ detail }) => {
    if (detail <= 1) {
      firstView.disconnect()
      player.playOrSkip()
    }
  })
  window.addEventListener('pagehide', player.skip)
  window.matchMedia(REDUCED_MOTION).addEventListener('change', () => {
    player.skip()
    placePlayButton()
  })
  placePlayButton()
  if (stage.isStill()) {
    playFirst()
  } else {
    firstView.observe(elementOf(LETTER_IDS.scene))
  }
}
