import { LACRE } from '#repo/packages/lacre/src/lacre.config.ts'

export const PURPOSE_PROBLEMS = Object.freeze({
  tooLong: `The purpose is too long. It can have up to ${LACRE.purpose.maxBytes} plain letters, and fewer with accents or emoji.`,
  brokenText:
    'The purpose holds half of a character, such as a cut emoji. Delete it and type it again.',
})
