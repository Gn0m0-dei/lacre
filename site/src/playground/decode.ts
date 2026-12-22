import { ExpiredError, LacreError } from '#repo/packages/lacre/src/errors.ts'
import type { OpenContext, OpenOptions } from '#repo/packages/lacre/src/lacre.model.ts'
import { openWith } from '#repo/packages/lacre/src/token.ts'
import { DECODE_TEXT, TOKEN_PROBLEMS, TOKEN_TEXT } from './decode.config.ts'
import { factsOf, nowInSeconds, secondsOf } from './facts.ts'
import { jsonOf } from './fields.ts'
import { mainKeyOf, passphraseProblems } from './passphrase.ts'
import {
  type DecodeForm,
  type DecodeResult,
  DecodeStatus,
  FormPlace,
  type FormProblem,
  type OpenedResult,
} from './playground.model.ts'
import { purposeOptions, purposeProblems } from './purpose.ts'

const longestLike = (pattern: RegExp, pieces: readonly string[]) =>
  pieces
    .filter((piece) => pattern.test(piece))
    .toSorted((left, right) => right.length - left.length)

const piecesOf = (text: string) => text.split(TOKEN_TEXT.separator)

const hasWholeToken = (text: string) => piecesOf(text).some((piece) => TOKEN_TEXT.whole.test(piece))

const areLongLines = (lines: readonly string[]) =>
  lines.slice(0, -1).every(({ length }) => length >= TOKEN_TEXT.minLineLength)

const standApart = ([first = '', ...others]: readonly string[]) =>
  hasWholeToken(first) && others.every((line) => TOKEN_TEXT.apart.test(line) || hasWholeToken(line))

const isOneBrokenLine = (lines: readonly string[]) =>
  areLongLines(lines) &&
  !lines.slice(1).some((line) => TOKEN_TEXT.whiteSpace.test(line)) &&
  !standApart(lines)

const joinedPiecesOf = (lines: readonly string[]) => piecesOf(lines.join(''))

const currentTokensIn = (text: string) => {
  const pieces = piecesOf(text)
  const chunks = text.trim().split(TOKEN_TEXT.whiteSpace)
  const paragraphs = text
    .trim()
    .split(TOKEN_TEXT.paragraphBreak)
    .map((paragraph) => paragraph.split(TOKEN_TEXT.lineBreak).map((line) => line.trim()))
  const brokenLines = [chunks, ...paragraphs].filter(isOneBrokenLine)
  const joinableLines = areLongLines(chunks) ? [chunks, ...paragraphs] : paragraphs
  return [
    ...longestLike(TOKEN_TEXT.whole, brokenLines.flatMap(joinedPiecesOf)),
    ...longestLike(TOKEN_TEXT.whole, pieces),
    ...longestLike(TOKEN_TEXT.whole, joinableLines.flatMap(joinedPiecesOf)),
    ...longestLike(TOKEN_TEXT.current, pieces),
  ]
}

export const tokenIn = (text: string) => {
  const [token = ''] = [...currentTokensIn(text), ...longestLike(TOKEN_TEXT.old, piecesOf(text))]
  return token
}

const tokenProblems = (text: string, token: string): readonly FormProblem[] => {
  if (token) {
    return []
  }
  const message = text.trim() ? TOKEN_PROBLEMS.notAToken : TOKEN_PROBLEMS.empty
  return [{ place: FormPlace.Token, message }]
}

const openAt = async (
  token: string,
  options: OpenOptions,
  context: OpenContext,
): Promise<OpenedResult> => {
  const opened = await openWith(token, options, context)
  return {
    status: DecodeStatus.Opened,
    message: DECODE_TEXT.opened,
    value: opened.value,
    valueText: jsonOf(opened.value),
    ...factsOf(token, opened),
  }
}

const openExpired = async (
  token: string,
  options: OpenOptions,
  mainKey: Promise<CryptoKey>,
  expiresAt: Date,
): Promise<OpenedResult> => {
  const opened = await openAt(token, options, { mainKey, now: secondsOf(expiresAt.getTime()) })
  return {
    ...opened,
    status: DecodeStatus.Expired,
    message: DECODE_TEXT.expired(opened.expiryText),
  }
}

const unopened = (token: string, purpose: string): DecodeResult => ({
  status: DecodeStatus.Unopened,
  token,
  message: purpose ? DECODE_TEXT.unopenedWithPurpose : DECODE_TEXT.unopened,
  purposeHint: DECODE_TEXT.purposeHint,
})

const open = async (token: string, passphrase: string, purpose: string): Promise<DecodeResult> => {
  const mainKey = mainKeyOf(passphrase)
  const options = purposeOptions(purpose)
  try {
    return await openAt(token, options, { mainKey, now: nowInSeconds() })
  } catch (error) {
    if (error instanceof ExpiredError) {
      return openExpired(token, options, mainKey, error.expiresAt)
    }
    if (error instanceof LacreError) {
      return unopened(token, purpose)
    }
    throw error
  }
}

const openFirst = async (
  text: string,
  passphrase: string,
  purpose: string,
): Promise<DecodeResult> => {
  const tokens = Array.from(new Set(currentTokensIn(text)))
  const results = await Promise.all(tokens.map((token) => open(token, passphrase, purpose)))
  return (
    results.find(({ status }) => status === DecodeStatus.Opened) ??
    results.find(({ status }) => status === DecodeStatus.Expired) ??
    unopened(tokenIn(text), purpose)
  )
}

export const decodeForm = async ({
  token: text,
  passphrase,
  purpose,
}: DecodeForm): Promise<DecodeResult> => {
  const token = tokenIn(text)
  if (TOKEN_TEXT.old.test(token)) {
    return { status: DecodeStatus.OldVersion, token, message: DECODE_TEXT.oldVersion }
  }
  const problems = [
    ...tokenProblems(text, token),
    ...passphraseProblems(passphrase),
    ...purposeProblems(purpose),
  ]
  return problems.length
    ? { status: DecodeStatus.Invalid, problems }
    : openFirst(text, passphrase, purpose)
}
