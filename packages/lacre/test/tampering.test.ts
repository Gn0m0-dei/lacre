import { describe, expect, it } from 'vite-plus/test'
import { encodeToken } from '#lacre/envelope.js'
import { ExpiredError, LacreError, UnknownCodecError } from '#lacre/errors.js'
import { Mode } from '#lacre/lacre.model.js'
import { AlterationOutcome } from './fixtures.model.js'
import type { AlterationCheck, FavoriteValues, FlagCombinationCase } from './fixtures.model.js'
import { FIXTURES } from './lacre.fixtures.js'
import { allRejected, bitFlips, lengthChanges, outcomeOf, verdictsOf } from './tokens.utils.js'

const { context } = FIXTURES

const { ids, favorites, favoritesDecoding } = FIXTURES.envelope

const { flagCombinations, failureStages } = FIXTURES.tampering

const modes = Object.values(Mode)

const failuresPastTheTag = `${ExpiredError.name}, ${UnknownCodecError.name} or a codec failure`

const issue = (mode: Mode, { options }: FlagCombinationCase) =>
  encodeToken(ids, { ...favorites, mode, ...options }, context)

const checkIn = (mode: Mode) => {
  const check: AlterationCheck<FavoriteValues> = {
    options: { ...favoritesDecoding, mode },
    now: context.now,
    outcomes: failureStages.outcomes,
  }
  return check
}

describe('tampering', () => {
  describe.each(modes)('a %s token', (mode) => {
    describe.each(flagCombinations)('$label', (flagCombination) => {
      it(`is accepted unaltered, so the rejections below come from the alterations (${flagCombination.source})`, async () => {
        expect(await outcomeOf(await issue(mode, flagCombination), checkIn(mode))).toBe(
          AlterationOutcome.Accepted,
        )
      })

      it(`is rejected with a ${LacreError.name} after a flip of any one of its bits, never by ${failuresPastTheTag}, which come after its tag (${flagCombination.source}, and the decode order of the ${failureStages.source})`, async () => {
        const alterations = bitFlips(await issue(mode, flagCombination))
        expect(await verdictsOf(alterations, checkIn(mode))).toEqual(allRejected(alterations))
      })

      it(`is rejected with a ${LacreError.name} when cut to any shorter length, down to no byte, or given one more byte, never by ${failuresPastTheTag}, which come after its tag (${flagCombination.source}, and the decode order of the ${failureStages.source})`, async () => {
        const alterations = lengthChanges(await issue(mode, flagCombination))
        expect(await verdictsOf(alterations, checkIn(mode))).toEqual(allRejected(alterations))
      })
    })
  })
})
