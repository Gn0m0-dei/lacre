import { decodeForm } from './decode.ts'
import {
  boxOf,
  controlAt,
  elementOf,
  forgetUse,
  memberOf,
  onClick,
  onUse,
  pressOnly,
  showOnly,
  showProblems,
  textElement,
  writeText,
} from './dom.adapter.ts'
import {
  controlIdOf,
  panelIdOf,
  PLAYGROUND_IDS,
  PLAYGROUND_TEXT,
  RESULT_TEXT,
} from './page.config.ts'
import {
  type Announcer,
  type DecodeSection,
  type ReadableRow,
  SectionName,
  type TokenHandover,
} from './page.model.ts'
import {
  asksForPurpose,
  colouredParts,
  decodePrompt,
  isAnotherToken,
  passphraseIn,
  readableRows,
  refreshWith,
  sizeText,
} from './page.ts'
import { pauseBeforeDeriving } from './passphrase.ts'
import {
  type DecodeResult,
  DecodeStatus,
  FormPlace,
  type FormProblem,
  type OpenedResult,
  type TokenPart,
  ValueMode,
} from './playground.model.ts'
import { paintToken } from './token-view.adapter.ts'

const RESULTS = Object.freeze([PLAYGROUND_IDS.decodeResult, PLAYGROUND_IDS.decodeWaiting])

const DETAILS = Object.freeze([
  PLAYGROUND_IDS.decodeJson,
  PLAYGROUND_IDS.decodeExpiry,
  PLAYGROUND_IDS.decodeVersion,
  PLAYGROUND_IDS.decodeSize,
])

const VIEWS = Object.freeze({
  [ValueMode.Fields]: PLAYGROUND_IDS.decodeRowsBox,
  [ValueMode.Json]: PLAYGROUND_IDS.decodeJson,
})

const NOTHING: TokenHandover = Object.freeze({ token: '', passphrase: '', purpose: '' })

const rowElement = ({ name, kindLabel, text }: ReadableRow) => {
  const row = document.createElement('tr')
  const heading = textElement('th', name)
  heading.setAttribute('scope', 'row')
  const value = textElement('td', text || PLAYGROUND_TEXT.noText)
  value.toggleAttribute('data-empty', !text)
  row.append(heading, value, textElement('td', kindLabel))
  return row
}

export const startDecode = (announcer: Announcer): DecodeSection => {
  const section = boxOf(panelIdOf(SectionName.Decode))
  const token = elementOf(controlIdOf(SectionName.Decode, FormPlace.Token), HTMLTextAreaElement)
  const passphrase = controlAt(section, FormPlace.Passphrase)
  const purpose = controlAt(section, FormPlace.Purpose)
  const problemsNow = new Set<FormProblem>()
  const latest = { isUntouched: true, view: ValueMode.Fields, hasRows: false }

  const renderProblems = () => showProblems(section, [...problemsNow])

  const showPurpose = (isUnopened: boolean) => {
    boxOf(PLAYGROUND_IDS.decodePurposeBox).hidden = !asksForPurpose({
      isUnopened,
      isInUse: purpose === document.activeElement,
      purpose: purpose.value,
    })
  }

  const showView = () => {
    const view = latest.hasRows ? latest.view : ValueMode.Json
    showOnly(VIEWS[view], Object.values(VIEWS))
    pressOnly(section.id, view)
  }

  const showDetails = (result: OpenedResult) => {
    const rows = readableRows(result)
    latest.hasRows = rows.length > 0
    boxOf(PLAYGROUND_IDS.decodeRows).replaceChildren(...rows.map(rowElement))
    writeText(PLAYGROUND_IDS.decodeJson, result.valueText)
    writeText(
      PLAYGROUND_IDS.decodeExpiryLabel,
      result.status === DecodeStatus.Expired ? PLAYGROUND_TEXT.expired : PLAYGROUND_TEXT.expires,
    )
    writeText(PLAYGROUND_IDS.decodeExpiry, result.expiryText)
    writeText(PLAYGROUND_IDS.decodeVersion, String(result.version))
    writeText(PLAYGROUND_IDS.decodeSize, sizeText(result.size))
    showView()
  }

  const forgetDetails = () => {
    boxOf(PLAYGROUND_IDS.decodeRows).replaceChildren()
    DETAILS.forEach((id) => writeText(id, ''))
  }

  const paint = (parts: readonly TokenPart[]) => {
    paintToken(PLAYGROUND_IDS.decodeToken, parts)
    boxOf(PLAYGROUND_IDS.decodeParts).hidden = !parts.length
  }

  const showWaiting = (text: string) => {
    forgetDetails()
    writeText(PLAYGROUND_IDS.decodeMessage, '')
    boxOf(PLAYGROUND_IDS.decodeViews).hidden = true
    writeText(PLAYGROUND_IDS.decodeWaiting, text)
    showOnly(PLAYGROUND_IDS.decodeWaiting, RESULTS)
  }

  const show = (result: DecodeResult) => {
    const isInvalid = result.status === DecodeStatus.Invalid
    problemsNow.clear()
    showPurpose(result.status === DecodeStatus.Unopened)
    if (isInvalid) {
      result.problems.forEach((problem) => problemsNow.add(problem))
      const prompt = decodePrompt(result.problems)
      const [problem = prompt] = renderProblems()
      showWaiting(prompt)
      announcer.say(problem)
      return
    }
    renderProblems()
    paint(result.status === DecodeStatus.OldVersion ? [] : colouredParts(result.token))
    const isOpen = result.status === DecodeStatus.Opened || result.status === DecodeStatus.Expired
    if (isOpen) {
      showDetails(result)
    } else {
      forgetDetails()
    }
    if (result.status === DecodeStatus.Unopened) {
      writeText(PLAYGROUND_IDS.decodePurposeHint, result.purposeHint)
    }
    boxOf(PLAYGROUND_IDS.decodeDetails).hidden = !isOpen
    boxOf(PLAYGROUND_IDS.decodeViews).hidden = !isOpen || !latest.hasRows
    boxOf(PLAYGROUND_IDS.decodeResult).dataset['status'] = result.status
    writeText(PLAYGROUND_IDS.decodeMessage, result.message)
    showOnly(PLAYGROUND_IDS.decodeResult, RESULTS)
    announcer.say(result.message)
  }

  const fail = (error: Error) => {
    console.error(error)
    showWaiting(RESULT_TEXT.decodeFailed)
    announcer.say(RESULT_TEXT.decodeFailed)
  }

  const openLatest = refreshWith({
    run: decodeForm,
    pauseBefore: pauseBeforeDeriving,
    setStale: (isStale) => {
      boxOf(PLAYGROUND_IDS.decodeResult).toggleAttribute('data-stale', isStale)
    },
    apply: show,
    fail,
  })

  const open = () => {
    announcer.hush()
    paint(colouredParts(token.value))
    void openLatest({
      token: token.value,
      passphrase: passphraseIn(passphrase.value),
      purpose: purpose.value,
    })
  }

  const fill = (handover: TokenHandover) => {
    token.value = handover.token
    passphrase.value = handover.passphrase
    purpose.value = handover.purpose
    forgetUse(section)
    open()
  }

  const replaceOnPaste = (text: string) => {
    if (!isAnotherToken(text, token.value)) {
      return
    }
    if (latest.isUntouched) {
      passphrase.value = ''
      purpose.value = ''
    }
    token.select()
  }

  token.addEventListener('paste', (event) => {
    replaceOnPaste(event.clipboardData?.getData('text') ?? '')
  })
  section.addEventListener('input', () => {
    latest.isUntouched = false
    open()
  })
  onUse(section, ({ value }) => value !== '', renderProblems)
  onClick(PLAYGROUND_IDS.decodeClear, () => {
    latest.isUntouched = false
    fill(NOTHING)
    token.focus()
  })
  section.querySelectorAll<HTMLElement>('[data-view]').forEach((button) => {
    button.addEventListener('click', () => {
      latest.view = memberOf(Object.values(ValueMode), button.dataset['view'])
      showView()
    })
  })
  fill(NOTHING)

  return {
    receive: (handover) => {
      latest.isUntouched = true
      fill(handover)
    },
    isUntouched: () => latest.isUntouched,
  }
}
