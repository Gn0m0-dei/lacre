import { fromBase64Url, toBase64Url } from '#lacre/base64url.js'
import { concatBytes } from '#lacre/concat-bytes.js'
import { decodeToken } from '#lacre/envelope.js'
import { LacreError } from '#lacre/errors.js'
import { AlterationKind, AlterationOutcome } from './fixtures.model.js'
import type {
  AlterationCheck,
  AlterationVerdict,
  AlteredToken,
  ByteViewChange,
  FailureOutcomes,
} from './fixtures.model.js'

const TOKENS = Object.freeze({ bitsPerByte: 8, appendedByte: 0x00 })

const mutate = (token: string, change: ByteViewChange) => {
  const bytes = fromBase64Url(token)
  change(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength))
  return toBase64Url(bytes)
}

export const tokenBytes = (token: string) => fromBase64Url(token)

export const flipBit = (token: string, bit: number) =>
  mutate(token, (view) => {
    const offset = Math.floor(bit / TOKENS.bitsPerByte)
    view.setUint8(offset, view.getUint8(offset) ^ (1 << (bit % TOKENS.bitsPerByte)))
  })

export const setByte = (token: string, offset: number, value: number) =>
  mutate(token, (view) => {
    view.setUint8(offset, value)
  })

export const setUint32 = (token: string, offset: number, value: number) =>
  mutate(token, (view) => {
    view.setUint32(offset, value)
  })

export const truncateBytes = (token: string, length: number) =>
  toBase64Url(fromBase64Url(token).subarray(0, length))

export const appendByte = (token: string) =>
  toBase64Url(concatBytes(fromBase64Url(token), Uint8Array.of(TOKENS.appendedByte)))

const failureOutcome = (error: LacreError, outcomes: FailureOutcomes) =>
  error.cause == null ? outcomes[error.name] : AlterationOutcome.PassedTag

export const outcomeOf = async <Values>(
  token: string,
  { options, now, outcomes }: AlterationCheck<Values>,
) => {
  try {
    await decodeToken(token, options, now)
    return AlterationOutcome.Accepted
  } catch (error) {
    if (error instanceof LacreError) {
      return failureOutcome(error, outcomes)
    }
    throw error
  }
}

const altered = (kind: AlterationKind, at: number, token: string) => {
  const alteredToken: AlteredToken = { alteration: { kind, at }, token }
  return alteredToken
}

export const bitFlips = (token: string) =>
  Array.from({ length: tokenBytes(token).length * TOKENS.bitsPerByte }, (_entry, bit) =>
    altered(AlterationKind.BitFlipped, bit, flipBit(token, bit)),
  )

export const lengthChanges = (token: string) => {
  const { length } = tokenBytes(token)
  return [
    ...Array.from({ length }, (_entry, cut) =>
      altered(AlterationKind.CutToLength, cut, truncateBytes(token, cut)),
    ),
    altered(AlterationKind.ByteAppended, length, appendByte(token)),
  ]
}

export const verdictsOf = <Values>(
  alterations: readonly AlteredToken[],
  check: AlterationCheck<Values>,
) =>
  Promise.all(
    alterations.map(async ({ alteration, token }) => {
      const verdict: AlterationVerdict = { alteration, outcome: await outcomeOf(token, check) }
      return verdict
    }),
  )

export const allRejected = (alterations: readonly AlteredToken[]) =>
  alterations.map(({ alteration }) => {
    const verdict: AlterationVerdict = { alteration, outcome: AlterationOutcome.Rejected }
    return verdict
  })
