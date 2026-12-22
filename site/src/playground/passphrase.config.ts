import { LACRE } from '#repo/packages/lacre/src/lacre.config.ts'

const { minCodePoints } = LACRE.passphrase

export const PASSPHRASE_PROBLEMS = Object.freeze({
  empty: 'Type the passphrase.',
  tooShort: (length: number) =>
    `The passphrase needs at least ${minCodePoints} characters, and this one has ${length}.`,
  brokenText:
    'The passphrase holds half of a character, such as a cut emoji. Delete it and type it again.',
})

export const PASSPHRASE_TEXT = Object.freeze({
  warning: 'Do not type a passphrase that you use for real. Try the page with a generated one.',
  insecurePage:
    'This browser only encrypts on secure pages. Open this page with an address that starts with https.',
})

export const DERIVATION = Object.freeze({ remembered: 8, pauseMilliseconds: 250 })

export const GENERATED = Object.freeze({
  length: 43,
  characters: 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789-_+=:@%',
})
