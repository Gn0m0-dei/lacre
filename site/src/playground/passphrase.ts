import { LACRE } from '#repo/packages/lacre/src/lacre.config.ts'
import { deriveMainKey } from '#repo/packages/lacre/src/passphrase.ts'
import { DERIVATION, GENERATED, PASSPHRASE_PROBLEMS } from './passphrase.config.ts'
import { FormPlace, type FormProblem, type PassphraseHolder } from './playground.model.ts'

const problemOf = (message: string): readonly FormProblem[] => [
  { place: FormPlace.Passphrase, message },
]

export const passphraseProblems = (passphrase: string): readonly FormProblem[] => {
  if (!passphrase) {
    return problemOf(PASSPHRASE_PROBLEMS.empty)
  }
  if (!passphrase.isWellFormed()) {
    return problemOf(PASSPHRASE_PROBLEMS.brokenText)
  }
  const { length } = Array.from(passphrase)
  return length < LACRE.passphrase.minCodePoints
    ? problemOf(PASSPHRASE_PROBLEMS.tooShort(length))
    : []
}

const mainKeys = new Map<string, Promise<CryptoKey>>()

const forgetOldest = () => {
  const [oldest] = mainKeys.keys()
  if (oldest && mainKeys.size > DERIVATION.remembered) {
    mainKeys.delete(oldest)
  }
}

const startDeriving = (passphrase: string) => {
  const mainKey = deriveMainKey(passphrase)
  mainKey.catch(() => mainKeys.delete(passphrase))
  return mainKey
}

export const mainKeyOf = (passphrase: string) => {
  const mainKey = mainKeys.get(passphrase) ?? startDeriving(passphrase)
  mainKeys.delete(passphrase)
  mainKeys.set(passphrase, mainKey)
  forgetOldest()
  return mainKey
}

export const pauseBeforeDeriving = ({ passphrase }: PassphraseHolder) => {
  const isReady = mainKeys.has(passphrase) || passphraseProblems(passphrase).length
  return isReady ? 0 : DERIVATION.pauseMilliseconds
}

const characterOf = (byte: number) =>
  GENERATED.characters.charAt(byte % GENERATED.characters.length)

export const generatePassphrase = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(GENERATED.length)), characterOf).join('')
