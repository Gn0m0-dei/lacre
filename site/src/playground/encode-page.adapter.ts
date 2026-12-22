import {
  boxOf,
  buttonOf,
  controlAt,
  controlsIn,
  elementOf,
  markUsed,
  memberOf,
  onClick,
  onUse,
  pressOnly,
  showOnly,
  showProblems,
  writeText,
} from './dom.adapter.ts'
import { LIFETIMES } from './encode.config.ts'
import { encodeForm } from './encode.ts'
import { EXAMPLE_VALUE } from './fields.config.ts'
import { readValue, switchMode } from './fields.ts'
import { readRows, startRows, writeRows } from './field-rows.adapter.ts'
import { LACRE } from '#repo/packages/lacre/src/lacre.config.ts'
import {
  controlIdOf,
  panelIdOf,
  PAUSES,
  PLAYGROUND_IDS,
  PLAYGROUND_TEXT,
  RESULT_TEXT,
} from './page.config.ts'
import { colouredParts, localTimeValue, passphraseIn, refreshWith, sizeText } from './page.ts'
import { type Announcer, type EncodeSection, type Listener, SectionName } from './page.model.ts'
import { generatePassphrase, mainKeyOf, pauseBeforeDeriving } from './passphrase.ts'
import {
  type EncodeForm,
  type EncodeResult,
  EncodeStatus,
  ExpiryChoice,
  FormPlace,
  type FormProblem,
  type ValueForm,
  ValueMode,
} from './playground.model.ts'
import { paintToken, selectToken } from './token-view.adapter.ts'

const OUTPUTS = Object.freeze([PLAYGROUND_IDS.encodeOutput, PLAYGROUND_IDS.encodeWaiting])

const BOXES = Object.freeze({
  [ValueMode.Fields]: PLAYGROUND_IDS.encodeFieldsBox,
  [ValueMode.Json]: PLAYGROUND_IDS.encodeJsonBox,
})

const tomorrow = () =>
  new Date(Date.now() + LIFETIMES[ExpiryChoice.Day] * LACRE.expiry.millisecondsPerSecond)

export const startEncode = (announcer: Announcer, onOpen: Listener): EncodeSection => {
  const section = boxOf(panelIdOf(SectionName.Encode))
  const expiryChoice = elementOf(PLAYGROUND_IDS.encodeExpiryChoice, HTMLSelectElement)
  const date = elementOf(controlIdOf(SectionName.Encode, FormPlace.Expiry), HTMLInputElement)
  const json = controlAt(section, FormPlace.Json)
  const passphrase = controlAt(section, FormPlace.Passphrase)
  const purpose = controlAt(section, FormPlace.Purpose)
  const makers = [buttonOf(PLAYGROUND_IDS.encodeCopy), buttonOf(PLAYGROUND_IDS.encodeOpen)]
  const problemsNow = new Set<FormProblem>()
  const latest = {
    token: '',
    mode: ValueMode.Fields,
    sealing: Promise.resolve(),
    copyTimer: setTimeout(() => {}),
  }

  const readValueForm = (): ValueForm => ({
    mode: latest.mode,
    fields: readRows(),
    json: json.value,
  })

  const readForm = (): EncodeForm => ({
    value: readValueForm(),
    passphrase: passphraseIn(passphrase.value),
    expiry: {
      choice: memberOf(Object.values(ExpiryChoice), expiryChoice.value),
      date: date.value,
    },
    purpose: purpose.value,
  })

  const renderProblems = () => showProblems(section, [...problemsNow])

  const keepProblems = (problems: readonly FormProblem[]) => {
    problemsNow.clear()
    problems.forEach((problem) => problemsNow.add(problem))
    return renderProblems()
  }

  const showWaiting = (text: string) => {
    latest.token = ''
    writeText(PLAYGROUND_IDS.encodeWaiting, text)
    showOnly(PLAYGROUND_IDS.encodeWaiting, OUTPUTS)
  }

  const setStale = (isStale: boolean) => {
    boxOf(PLAYGROUND_IDS.encodeOutput).toggleAttribute('data-stale', isStale)
    makers.forEach((button) => {
      button.disabled = isStale
    })
  }

  const labelCopy = (text: string) => {
    clearTimeout(latest.copyTimer)
    buttonOf(PLAYGROUND_IDS.encodeCopy).textContent = text
  }

  const show = (result: EncodeResult) => {
    labelCopy(PLAYGROUND_TEXT.copy)
    if (result.status === EncodeStatus.Invalid) {
      const [problem = RESULT_TEXT.waiting] = keepProblems(result.problems)
      showWaiting(RESULT_TEXT.waiting)
      announcer.say(problem)
      return
    }
    keepProblems([])
    latest.token = result.token
    paintToken(PLAYGROUND_IDS.encodeToken, colouredParts(result.token))
    writeText(
      PLAYGROUND_IDS.encodeFacts,
      `${sizeText(result.size)}. ${PLAYGROUND_TEXT.expires}: ${result.expiryText}.`,
    )
    showOnly(PLAYGROUND_IDS.encodeOutput, OUTPUTS)
    announcer.say(RESULT_TEXT.sealed)
  }

  const fail = (error: Error) => {
    console.error(error)
    showWaiting(RESULT_TEXT.encodeFailed)
    announcer.say(RESULT_TEXT.encodeFailed)
  }

  const sealLatest = refreshWith({
    run: encodeForm,
    pauseBefore: pauseBeforeDeriving,
    setStale,
    apply: show,
    fail,
  })

  const seal = () => {
    announcer.hush()
    writeText(PLAYGROUND_IDS.encodeJsonNote, '')
    writeText(PLAYGROUND_IDS.encodePurposeInUse, purpose.value && `: ${purpose.value}`)
    latest.sealing = sealLatest(readForm())
  }

  const fillValue = ({ mode, fields, json: text }: ValueForm) => {
    latest.mode = mode
    json.value = text
    writeRows(fields)
    showOnly(BOXES[mode], Object.values(BOXES))
    pressOnly(section.id, mode)
  }

  const chooseMode = (mode: ValueMode) => {
    const current = readValueForm()
    if (current.mode === mode) {
      return
    }
    const { form, problems } = switchMode(current, mode)
    if (form.mode === mode) {
      fillValue(form)
      seal()
      return
    }
    const [{ message } = { message: '' }] = problems
    if (readValue(current).isValid) {
      writeText(PLAYGROUND_IDS.encodeJsonNote, message)
    } else {
      controlsIn(boxOf(BOXES[current.mode])).forEach(markUsed)
      renderProblems()
    }
    announcer.say(message)
  }

  const chooseExpiry = () => {
    const isDate = expiryChoice.value === ExpiryChoice.Date
    boxOf(PLAYGROUND_IDS.encodeDateBox).hidden = !isDate
    if (isDate && !date.value) {
      date.valueAsNumber = localTimeValue(tomorrow())
    }
  }

  const tellCopy = (text: string) => {
    labelCopy(text)
    announcer.say(text)
    latest.copyTimer = setTimeout(() => labelCopy(PLAYGROUND_TEXT.copy), PAUSES.copiedMilliseconds)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(latest.token)
      tellCopy(PLAYGROUND_TEXT.copied)
    } catch (error) {
      console.error(error)
      selectToken(PLAYGROUND_IDS.encodeToken)
      tellCopy(PLAYGROUND_TEXT.copyByHand)
    }
  }

  const generate = () => {
    passphrase.value = generatePassphrase()
    void mainKeyOf(passphrase.value)
  }

  startRows(seal)
  expiryChoice.addEventListener('input', chooseExpiry)
  section.addEventListener('input', seal)
  onUse(section, () => true, renderProblems)
  onClick(PLAYGROUND_IDS.encodeGenerate, () => {
    generate()
    seal()
  })
  onClick(PLAYGROUND_IDS.encodeCopy, () => void copy())
  onClick(PLAYGROUND_IDS.encodeOpen, onOpen)
  section.querySelectorAll<HTMLElement>('[data-view]').forEach((button) => {
    button.addEventListener('click', () => {
      chooseMode(memberOf(Object.values(ValueMode), button.dataset['view']))
    })
  })

  expiryChoice.value = ExpiryChoice.Never
  date.value = ''
  purpose.value = ''
  generate()
  chooseExpiry()
  fillValue(EXAMPLE_VALUE)
  seal()

  return {
    handover: async () => {
      await latest.sealing
      return {
        token: latest.token,
        passphrase: passphraseIn(passphrase.value),
        purpose: purpose.value,
      }
    },
  }
}
