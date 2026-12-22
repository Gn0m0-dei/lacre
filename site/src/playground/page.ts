import { TOKEN_TEXT } from './decode.config.ts'
import { tokenIn } from './decode.ts'
import { FIELD_KIND_LABELS } from './fields.config.ts'
import { fieldsOf } from './fields.ts'
import { latestOnly } from './latest.ts'
import {
  LINE_BREAKS,
  MILLISECONDS_PER_MINUTE,
  PLAYGROUND_TEXT,
  RESULT_TEXT,
} from './page.config.ts'
import type {
  Check,
  DecodeSection,
  EncodeSection,
  PlacedProblems,
  PurposeNeed,
  ReadableRow,
  Refresh,
} from './page.model.ts'
import {
  FormPlace,
  type FormProblem,
  type OpenedResult,
  type TokenPart,
  type TokenSize,
  type ValueField,
} from './playground.model.ts'
import { partsOf } from './parts.ts'

export const colouredParts = (text: string): readonly TokenPart[] => {
  const token = tokenIn(text)
  return TOKEN_TEXT.current.test(token) ? partsOf(token) : []
}

export const isAnotherToken = (pasted: string, current: string) => {
  const token = tokenIn(pasted)
  return token !== '' && token !== tokenIn(current)
}

export const passphraseIn = (text: string) => text.replaceAll(LINE_BREAKS, '')

export const removeLabel = (name: string) =>
  name ? PLAYGROUND_TEXT.removeNamedField(name) : PLAYGROUND_TEXT.removeField

export const placesUsedByKind = ({ name }: Pick<ValueField, 'name'>): readonly FormPlace[] =>
  name ? [FormPlace.FieldName, FormPlace.FieldText] : [FormPlace.FieldName]

export const refreshWith = <Input, Result>({
  run,
  pauseBefore,
  setStale,
  apply,
  fail,
}: Refresh<Input, Result>) => {
  const applyFresh = (result: Result) => {
    setStale(false)
    apply(result)
  }
  const runLatest = latestOnly(run, applyFresh, pauseBefore)
  return async (input: Input) => {
    setStale(true)
    await runLatest(input).catch((error: Error) => {
      setStale(false)
      fail(error)
    })
  }
}

export const createHandOver = (
  { handover }: EncodeSection,
  { receive, isUntouched }: DecodeSection,
) => {
  const handOver = async (isWelcome: Check) => {
    const current = await handover()
    if (current.token && isWelcome()) {
      receive(current)
    }
  }
  return {
    whenAsked: () => handOver(() => true),
    whileUntouched: async () => {
      if (isUntouched()) {
        await handOver(isUntouched)
      }
    },
  }
}

export const readableRows = ({ value }: Pick<OpenedResult, 'value'>): readonly ReadableRow[] => {
  const { fields, misfits } = fieldsOf(value)
  return misfits.length
    ? []
    : fields.map((field) => ({
        name: field.name,
        kindLabel: FIELD_KIND_LABELS[field.kind],
        text: field.text,
      }))
}

export const problemTextAt = ({ problems, place, fieldIndex }: PlacedProblems) =>
  problems.find(
    (problem) => problem.place === place && (problem.fieldIndex ?? fieldIndex) === fieldIndex,
  )?.message ?? ''

export const decodePrompt = (problems: readonly FormProblem[]) => {
  const places = problems.map(({ place }) => place)
  if (places.includes(FormPlace.Token)) {
    return RESULT_TEXT.noToken
  }
  return places.includes(FormPlace.Passphrase) ? RESULT_TEXT.noPassphrase : RESULT_TEXT.noPurpose
}

export const asksForPurpose = ({ isUnopened, isInUse, purpose }: PurposeNeed) =>
  isUnopened || isInUse || purpose.length > 0

export const sizeText = ({ characters, bytes }: TokenSize) => RESULT_TEXT.size(characters, bytes)

export const localTimeValue = (date: Date) => {
  const minutes = Math.floor(date.getTime() / MILLISECONDS_PER_MINUTE) - date.getTimezoneOffset()
  return minutes * MILLISECONDS_PER_MINUTE
}
