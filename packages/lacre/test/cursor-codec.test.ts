import { describe, expect, it } from 'vite-plus/test'
import { decode, encode, LacreError, Mode, TamperedError, UnknownCodecError } from '#lacre/index.js'
import { AlterationOutcome, VectorSource } from './fixtures.model.js'
import type { AlterationCheck, CursorValues, ReferenceTokenInput } from './fixtures.model.js'
import { fromHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import { referenceToken } from './reference.utils.js'
import { allRejected, bitFlips, lengthChanges, outcomeOf, verdictsOf } from './tokens.utils.js'

const { context, causeField, vectorNonce } = FIXTURES

const {
  codecId,
  value,
  page,
  pageDecoding,
  pageEntry,
  otherPurpose,
  otherCodecs,
  malformedPayloads,
} = FIXTURES.cursor

const { failureStages } = FIXTURES.tampering

const modes = Object.values(Mode)

const otherCodecNames = Object.keys(otherCodecs).join(', ')

const issue = (mode: Mode) => encode(value, { ...page, mode })

const checkIn = (mode: Mode) => {
  const check: AlterationCheck<CursorValues> = {
    options: { ...pageDecoding, mode },
    now: context.now,
    outcomes: failureStages.outcomes,
  }
  return check
}

const authenticTokenOf = (mode: Mode, payloadHex: string) => {
  const input: ReferenceTokenInput = {
    mode,
    keyId: page.keys.activeKeyId,
    codecId: codecId.id,
    masterKey: FIXTURES.keys.masterKey1,
    purpose: page.purpose,
    payload: fromHex(payloadHex),
    nonce: vectorNonce,
    padded: false,
  }
  return referenceToken(input)
}

describe('an application codec: the pagination cursor of the documented example', () => {
  describe.each(modes)('in a %s token', (mode) => {
    it(`decodes to the cursor it was issued with, under the codec name "${pageEntry.entry.codec}" (${pageEntry.source})`, async () => {
      expect(await decode(await issue(mode), { ...pageDecoding, mode })).toEqual(pageEntry.entry)
    })

    it(`is rejected with ${TamperedError.name} when decoded for purpose "${otherPurpose}" (${VectorSource.TokenEnvelopeSpec})`, async () => {
      await expect(
        decode(await issue(mode), { ...pageDecoding, mode, purpose: otherPurpose }),
      ).rejects.toThrow(TamperedError)
    })

    it(`is rejected with ${UnknownCodecError.name} when only ${otherCodecNames} is allowed (${VectorSource.PayloadCodecsSpec})`, async () => {
      await expect(
        decode(await issue(mode), { ...pageDecoding, mode, codecs: otherCodecs }),
      ).rejects.toThrow(UnknownCodecError)
    })

    it('is accepted unaltered, so the rejections below come from the alterations', async () => {
      expect(await outcomeOf(await issue(mode), checkIn(mode))).toBe(AlterationOutcome.Accepted)
    })

    it(`is rejected with a ${LacreError.name} after a flip of any one of its bits, before its codec reads the payload (decode order of the ${failureStages.source})`, async () => {
      const alterations = bitFlips(await issue(mode))
      expect(await verdictsOf(alterations, checkIn(mode))).toEqual(allRejected(alterations))
    })

    it(`is rejected with a ${LacreError.name} when cut to any shorter length, down to no byte, or given one more byte, before its codec reads the payload (decode order of the ${failureStages.source})`, async () => {
      const alterations = lengthChanges(await issue(mode))
      expect(await verdictsOf(alterations, checkIn(mode))).toEqual(allRejected(alterations))
    })

    it.each(malformedPayloads)(
      `is rejected with ${TamperedError.name} whose ${causeField} is the ${RangeError.name} its codec threw, when its authentic payload is $label ($source, and the ${VectorSource.TokenEnvelopeSpec})`,
      async ({ hex, rejection }) => {
        await expect(
          decode(authenticTokenOf(mode, hex), { ...pageDecoding, mode }),
        ).rejects.toMatchObject(rejection)
      },
    )
  })
})
