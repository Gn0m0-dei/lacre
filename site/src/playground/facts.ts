import { LACRE } from '#repo/packages/lacre/src/lacre.config.ts'
import { EXPIRY_TEXT } from './facts.config.ts'
import { TOKEN_LAYOUT } from './parts.config.ts'
import type { TokenExpiry, TokenFacts } from './playground.model.ts'

export const secondsOf = (milliseconds: number) =>
  Math.floor(milliseconds / LACRE.expiry.millisecondsPerSecond)

export const nowInSeconds = () => secondsOf(Date.now())

export const byteLengthOf = (characters: number) =>
  Math.floor((characters * TOKEN_LAYOUT.bitsPerCharacter) / TOKEN_LAYOUT.bitsPerByte)

export const factsOf = (token: string, { expiresAt }: TokenExpiry): TokenFacts => ({
  token,
  version: LACRE.token.version,
  size: { characters: token.length, bytes: byteLengthOf(token.length) },
  expiryText:
    expiresAt?.toLocaleString(EXPIRY_TEXT.locale, EXPIRY_TEXT.format) ?? EXPIRY_TEXT.never,
  ...(expiresAt && { expiresAt }),
})
