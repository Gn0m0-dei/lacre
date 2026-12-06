import { describe, expect, it } from 'vite-plus/test'
import { decodeToken, encodeToken } from '#lacre/envelope.js'
import { ExpiredError, LacreError, UnknownCodecError } from '#lacre/errors.js'
import { Mode } from '#lacre/lacre.model.js'
import { AlterationKind, AlterationOutcome } from './fixtures.model.js'
import type { AlteredToken, AlterationVerdict, FlagCombinationCase } from './fixtures.model.js'
import { FIXTURES } from './lacre.fixtures.js'
import { appendByte, flipBit, tokenBytes, truncateBytes } from './tokens.utils.js'

const { context } = FIXTURES

const { ids, favorites, favoritesDecoding } = FIXTURES.envelope

const { bitsPerByte } = FIXTURES.crypto.reference

const { flagCombinations, failureStages } = FIXTURES.tampering

const modes = Object.values(Mode)

const failuresPastTheTag = `${ExpiredError.name}, ${UnknownCodecError.name} or a codec failure`

const issue = (mode: Mode, { options }: FlagCombinationCase) =>
  encodeToken(ids, { ...favorites, mode, ...options }, context)

const failureOutcome = (error: LacreError) =>
  error.cause == null ? failureStages.outcomes[error.name] : AlterationOutcome.PassedTag

const outcomeOf = async (token: string, mode: Mode) => {
  try {
    await decodeToken(token, { ...favoritesDecoding, mode }, context.now)
    return AlterationOutcome.Accepted
  } catch (error) {
    if (error instanceof LacreError) {
      return failureOutcome(error)
    }
    throw error
  }
}

const altered = (kind: AlterationKind, at: number, token: string) => {
  const alteredToken: AlteredToken = { alteration: { kind, at }, token }
  return alteredToken
}

const bitFlips = (token: string) =>
  Array.from({ length: tokenBytes(token).length * bitsPerByte }, (_entry, bit) =>
    altered(AlterationKind.BitFlipped, bit, flipBit(token, bit)),
  )

const lengthChanges = (token: string) => {
  const { length } = tokenBytes(token)
  return [
    ...Array.from({ length }, (_entry, cut) =>
      altered(AlterationKind.CutToLength, cut, truncateBytes(token, cut)),
    ),
    altered(AlterationKind.ByteAppended, length, appendByte(token)),
  ]
}

const verdictsOf = (alterations: readonly AlteredToken[], mode: Mode) =>
  Promise.all(
    alterations.map(async ({ alteration, token }) => {
      const verdict: AlterationVerdict = { alteration, outcome: await outcomeOf(token, mode) }
      return verdict
    }),
  )

const allRejected = (alterations: readonly AlteredToken[]) =>
  alterations.map(({ alteration }) => {
    const verdict: AlterationVerdict = { alteration, outcome: AlterationOutcome.Rejected }
    return verdict
  })

describe('tampering', () => {
  describe.each(modes)('a %s token', (mode) => {
    describe.each(flagCombinations)('$label', (flagCombination) => {
      it(`is accepted unaltered, so the rejections below come from the alterations (${flagCombination.source})`, async () => {
        expect(await outcomeOf(await issue(mode, flagCombination), mode)).toBe(
          AlterationOutcome.Accepted,
        )
      })

      it(`is rejected with a ${LacreError.name} after a flip of any one of its bits, never by ${failuresPastTheTag}, which come after its tag (${flagCombination.source}, and the decode order of the ${failureStages.source})`, async () => {
        const alterations = bitFlips(await issue(mode, flagCombination))
        expect(await verdictsOf(alterations, mode)).toEqual(allRejected(alterations))
      })

      it(`is rejected with a ${LacreError.name} when cut to any shorter length, down to no byte, or given one more byte, never by ${failuresPastTheTag}, which come after its tag (${flagCombination.source}, and the decode order of the ${failureStages.source})`, async () => {
        const alterations = lengthChanges(await issue(mode, flagCombination))
        expect(await verdictsOf(alterations, mode)).toEqual(allRejected(alterations))
      })
    })
  })
})
