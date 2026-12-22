import { LACRE } from '#repo/packages/lacre/src/lacre.config.ts'
import type { OpenOptions } from '#repo/packages/lacre/src/lacre.model.ts'
import { FormPlace, type FormProblem } from './playground.model.ts'
import { PURPOSE_PROBLEMS } from './purpose.config.ts'

const problemOf = (message: string): readonly FormProblem[] => [
  { place: FormPlace.Purpose, message },
]

export const purposeProblems = (purpose: string): readonly FormProblem[] => {
  if (!purpose.isWellFormed()) {
    return problemOf(PURPOSE_PROBLEMS.brokenText)
  }
  const { length } = new TextEncoder().encode(purpose)
  return length > LACRE.purpose.maxBytes ? problemOf(PURPOSE_PROBLEMS.tooLong) : []
}

export const purposeOptions = (purpose: string): OpenOptions => (purpose ? { purpose } : {})
