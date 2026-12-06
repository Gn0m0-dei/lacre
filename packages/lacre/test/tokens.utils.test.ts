import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vite-plus/test'
import { encodeToken } from '#lacre/envelope.js'
import { ExpiredError, LacreError, UnknownCodecError } from '#lacre/errors.js'
import type { DecodeOptions } from '#lacre/lacre.model.js'
import { AlterationKind, AlterationOutcome, VectorSource } from './fixtures.model.js'
import type { AlterationCheck, AlteredToken } from './fixtures.model.js'
import { fromHex, toHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import {
  allRejected,
  bitFlips,
  lengthChanges,
  outcomeOf,
  tokenBytes,
  verdictsOf,
} from './tokens.utils.js'

const {
  source,
  tokenText,
  tokenHex,
  alterations,
  otherCodecs,
  verdictAlterations,
  verdicts,
  shortToken,
  shortTokenLengthChanges,
  shortTokenRejections,
  unreachableKeys,
  reference,
} = FIXTURES.tokens

const { context } = FIXTURES

const { ids, favorites, favoritesDecoding, payloadHex } = FIXTURES.envelope

const { expiring, expiredAfter } = FIXTURES.expiry

const { failingCodec, tamperingDecoding } = FIXTURES.codecsEnvelope

const { bitsPerByte } = FIXTURES.crypto.reference

const { failureStages } = FIXTURES.tampering

const { resolverFailure } = FIXTURES.keyring

const textOf = (hex: string) =>
  Buffer.from(hex, reference.hexEncoding).toString(reference.textEncoding)

const bufferFlip = (token: string, bit: number) => {
  const buffer = Buffer.from(token, reference.textEncoding)
  const offset = Math.floor(bit / bitsPerByte)
  buffer.writeUInt8(buffer.readUInt8(offset) ^ (1 << (bit % bitsPerByte)), offset)
  return buffer.toString(reference.textEncoding)
}

const bufferFlips = (token: string) =>
  Array.from(
    { length: Buffer.from(token, reference.textEncoding).length * bitsPerByte },
    (_entry, bit) => {
      const flipped: AlteredToken = {
        alteration: { kind: AlterationKind.BitFlipped, at: bit },
        token: bufferFlip(token, bit),
      }
      return flipped
    },
  )

const checkOf = <Values>(options: DecodeOptions<Values>, now = context.now) => {
  const check: AlterationCheck<Values> = { options, now, outcomes: failureStages.outcomes }
  return check
}

const favoritesCheck = checkOf(favoritesDecoding)

const expiringToken = () => encodeToken(ids, expiring, context)

const failingCodecToken = () =>
  encodeToken(fromHex(payloadHex), { ...favorites, codec: failingCodec }, context)

describe('token helpers', () => {
  it(`reads the bytes of the sign known token (${source})`, () => {
    expect(toHex(tokenBytes(tokenText))).toBe(tokenHex)
  })

  it(`reads the bytes of the sign known token as Buffer decodes its base64url (${VectorSource.NodeBufferBase64Url})`, () => {
    expect(toHex(tokenBytes(tokenText))).toBe(
      Buffer.from(tokenText, reference.textEncoding).toString(reference.hexEncoding),
    )
  })

  it.each(alterations)(
    'gives the token of the bytes computed by hand after $label, as Buffer encodes them ($source)',
    ({ alter, hex }) => {
      expect(alter(tokenText)).toBe(textOf(hex))
    },
  )

  it(`lists one flip of every bit of a token, labelled with the bit, as Buffer flips them (${VectorSource.NodeBufferBase64Url})`, () => {
    expect(bitFlips(shortToken)).toEqual(bufferFlips(shortToken))
  })

  it(`lists every cut of a token to a shorter length, then one appended byte, labelled with the length (${VectorSource.TokenBytesByHand})`, () => {
    expect(lengthChanges(shortToken)).toEqual(shortTokenLengthChanges)
  })

  it(`expects every alteration of a token to be rejected (${VectorSource.TokenBytesByHand})`, () => {
    expect(allRejected(shortTokenLengthChanges)).toEqual(shortTokenRejections)
  })

  it(`counts the sign known token as accepted (${source})`, async () => {
    expect(await outcomeOf(tokenText, favoritesCheck)).toBe(AlterationOutcome.Accepted)
  })

  it.each(alterations)(
    `counts the sign known token as rejected after $label, which fails at or before its tag ($source, and the decode order of the ${failureStages.source})`,
    async ({ alter }) => {
      expect(await outcomeOf(alter(tokenText), favoritesCheck)).toBe(AlterationOutcome.Rejected)
    },
  )

  it(`counts the sign known token, decoded with only other codecs allowed, as having passed the tag, since an ${UnknownCodecError.name} comes after it (${failureStages.source})`, async () => {
    expect(await outcomeOf(tokenText, checkOf({ ...favoritesDecoding, codecs: otherCodecs }))).toBe(
      AlterationOutcome.PassedTag,
    )
  })

  it(`counts a genuine token decoded after its expiry as having passed the tag, since an ${ExpiredError.name} comes after it (${failureStages.source})`, async () => {
    expect(
      await outcomeOf(
        await expiringToken(),
        checkOf(favoritesDecoding, context.now + expiredAfter),
      ),
    ).toBe(AlterationOutcome.PassedTag)
  })

  it(`labels the verdict of every alteration with it, accepting the unaltered token and rejecting a flipped bit (${source}, and ${VectorSource.TokenBytesByHand})`, async () => {
    expect(await verdictsOf(verdictAlterations, favoritesCheck)).toEqual(verdicts)
  })

  it(`counts a token whose codec throws after a valid tag as having passed the tag (${failureStages.source})`, async () => {
    expect(await outcomeOf(await failingCodecToken(), checkOf(tamperingDecoding))).toBe(
      AlterationOutcome.PassedTag,
    )
  })

  it(`lets an error that is not a ${LacreError.name} through unchanged`, async () => {
    await expect(
      outcomeOf(tokenText, checkOf({ ...favoritesDecoding, keys: unreachableKeys })),
    ).rejects.toBe(resolverFailure)
  })
})
