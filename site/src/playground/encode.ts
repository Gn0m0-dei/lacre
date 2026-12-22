import { drawRandom } from '#repo/packages/lacre/src/crypto.ts'
import { LACRE } from '#repo/packages/lacre/src/lacre.config.ts'
import { sealWith } from '#repo/packages/lacre/src/token.ts'
import { EXPIRY_PROBLEMS, LIFETIMES } from './encode.config.ts'
import { factsOf, nowInSeconds, secondsOf } from './facts.ts'
import { readValue } from './fields.ts'
import { mainKeyOf, passphraseProblems } from './passphrase.ts'
import {
  type EncodeForm,
  type EncodeResult,
  EncodeStatus,
  ExpiryChoice,
  type ExpiryForm,
  FormPlace,
  type Lifetime,
  type LifetimeReading,
  type TokenExpiry,
} from './playground.model.ts'
import { purposeOptions, purposeProblems } from './purpose.ts'

const dateProblem = (message: string): LifetimeReading => ({
  lifetime: {},
  problems: [{ place: FormPlace.Expiry, message }],
})

const lifetimeUntil = (date: string, now: number): LifetimeReading => {
  if (!date) {
    return dateProblem(EXPIRY_PROBLEMS.noDate)
  }
  const expiry = secondsOf(new Date(date).getTime())
  if (expiry <= now) {
    return dateProblem(EXPIRY_PROBLEMS.past)
  }
  return expiry <= LACRE.expiry.max
    ? { lifetime: { expiresIn: expiry - now }, problems: [] }
    : dateProblem(EXPIRY_PROBLEMS.tooFar)
}

const readLifetime = ({ choice, date }: ExpiryForm, now: number): LifetimeReading => {
  switch (choice) {
    case ExpiryChoice.Never:
      return { lifetime: {}, problems: [] }
    case ExpiryChoice.Date:
      return lifetimeUntil(date, now)
    default:
      return { lifetime: { expiresIn: LIFETIMES[choice] }, problems: [] }
  }
}

const expiryOf = ({ expiresIn }: Lifetime, now: number): TokenExpiry =>
  expiresIn ? { expiresAt: new Date((now + expiresIn) * LACRE.expiry.millisecondsPerSecond) } : {}

export const encodeForm = async ({
  value,
  passphrase,
  expiry,
  purpose,
}: EncodeForm): Promise<EncodeResult> => {
  const now = nowInSeconds()
  const reading = readValue(value)
  const { lifetime, problems: expiryProblems } = readLifetime(expiry, now)
  const otherProblems = [
    ...passphraseProblems(passphrase),
    ...expiryProblems,
    ...purposeProblems(purpose),
  ]
  if (!reading.isValid) {
    return { status: EncodeStatus.Invalid, problems: [...reading.problems, ...otherProblems] }
  }
  if (otherProblems.length) {
    return { status: EncodeStatus.Invalid, problems: otherProblems }
  }
  const token = await sealWith(
    reading.value,
    { ...lifetime, ...purposeOptions(purpose) },
    { mainKey: mainKeyOf(passphrase), random: drawRandom(), now },
  )
  return { status: EncodeStatus.Sealed, ...factsOf(token, expiryOf(lifetime, now)) }
}
