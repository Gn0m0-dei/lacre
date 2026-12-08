import { Buffer } from 'node:buffer'
import { describe, expect, expectTypeOf, it } from 'vite-plus/test'
import { bytes } from '#lacre/codecs/bytes.js'
import { idSet } from '#lacre/codecs/id-set.js'
import { decode, encodeToken } from '#lacre/envelope.js'
import { TamperedError, UnknownCodecError, VersionError } from '#lacre/errors.js'
import { Mode } from '#lacre/lacre.model.js'
import { IssuedToken, VectorSource } from './fixtures.model.js'
import type {
  DecodeAttempt,
  NumericNamedCodecValues,
  TamperingCase,
  TokenIssuer,
} from './fixtures.model.js'
import { fromHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import { referencePaddedBytesToken } from './reference.utils.js'

const { context, causeField } = FIXTURES

const { ids, payloadHex, favorites, favoritesDecoding, reference } = FIXTURES.envelope

const keylessKeyring = FIXTURES.keyring.keyless

const { hexEncoding } = FIXTURES.tokens.reference

const {
  messageSource,
  failingCodec,
  codecFailure,
  invalidPadding,
  tamperingDecoding,
  respelling,
  tamperings,
  codecFailureTampering,
  unknownVersions,
  duplicateCodecs,
  symbolNamedCodecs,
  codecNameMessage,
  namedDecoding,
  namedEntry,
  idReadCounter,
  idReads,
} = FIXTURES.codecsEnvelope

const modes = Object.values(Mode)

const causelessTamperings = tamperings.filter(({ rejection }) => rejection.cause == null)

const allowedCodecNames = Object.keys(namedDecoding.codecs).join(', ')

const issuers: Readonly<Record<IssuedToken, TokenIssuer>> = {
  [IssuedToken.Favorites]: (mode) => encodeToken(ids, { ...favorites, mode }, context),
  [IssuedToken.InvalidPadding]: (mode) =>
    Promise.resolve(referencePaddedBytesToken(mode, tamperingDecoding.purpose, invalidPadding.hex)),
  [IssuedToken.FailingCodec]: (mode) =>
    encodeToken(fromHex(payloadHex), { ...favorites, mode, codec: failingCodec }, context),
}

const issueFavorites = issuers[IssuedToken.Favorites]

const attemptOf = async ({ issued, change }: TamperingCase, mode: Mode) => {
  const genuine: DecodeAttempt = {
    token: await issuers[issued](mode),
    options: { ...tamperingDecoding, mode },
  }
  const { token, options } = change(genuine)
  return decode(token, options)
}

const causeOf = async <Value>(decoding: Promise<Value>) => {
  try {
    return await decoding
  } catch (error) {
    if (error instanceof TamperedError) {
      return error.cause
    }
    throw error
  }
}

const hexOfText = (token: string) =>
  Buffer.from(token, reference.tokenEncoding).toString(hexEncoding)

describe('codecs in the envelope', () => {
  describe.each(modes)('a %s token', (mode) => {
    it(`decodes to the name "${namedEntry.entry.codec}" of the allowed codec that matches it among ${allowedCodecNames}, with its value (${namedEntry.source})`, async () => {
      expect(await decode(await issueFavorites(mode), { ...namedDecoding, mode })).toEqual(
        namedEntry.entry,
      )
    })

    it(`reads the id of an allowed codec ${String(idReads.perCall)} time before decode returns its promise (${idReads.source})`, async () => {
      const counter = idReadCounter()
      const token = await issueFavorites(mode)
      const decoding = decode(token, {
        ...favoritesDecoding,
        mode,
        codecs: { favorites: counter.codec },
      })
      const readsAtCall = counter.reads()
      await decoding
      expect(readsAtCall).toBe(idReads.perCall)
    })

    it(`reads the id of an allowed codec ${String(idReads.perCall)} time in a whole decode call (${idReads.source})`, async () => {
      const counter = idReadCounter()
      const token = await issueFavorites(mode)
      await decode(token, { ...favoritesDecoding, mode, codecs: { favorites: counter.codec } })
      expect(counter.reads()).toBe(idReads.perCall)
    })

    it.each(tamperings)(
      `is rejected after $label with ${TamperedError.name} and the one message of every tampering ($source; message: ${messageSource})`,
      async (tampering) => {
        await expect(attemptOf(tampering, mode)).rejects.toMatchObject(tampering.rejection)
      },
    )

    it.each(causelessTamperings)(
      `is rejected after $label with no ${causeField} attached ($source)`,
      async (tampering) => {
        await expect(attemptOf(tampering, mode)).rejects.not.toHaveProperty(causeField)
      },
    )

    it(`is rejected after ${codecFailureTampering.label} with the very error the codec threw as its ${causeField}, not a copy (${codecFailureTampering.source})`, async () => {
      expect(await causeOf(attemptOf(codecFailureTampering, mode))).toBe(codecFailure)
    })

    it(`is rejected with ${UnknownCodecError.name}, so after a valid tag, when its padding is ${invalidPadding.label} and its codec is not allowed (${VectorSource.TokenEnvelopeSpec})`, async () => {
      const token = await issuers[IssuedToken.InvalidPadding](mode)
      await expect(decode(token, { ...favoritesDecoding, mode })).rejects.toThrow(UnknownCodecError)
    })

    it.each(unknownVersions)(
      `is rejected after $label with ${VersionError.name}, read before its mode, its length and its tag ($source)`,
      async ({ alter }) => {
        const token = alter(await issueFavorites(mode))
        await expect(decode(token, { ...favoritesDecoding, mode })).rejects.toThrow(VersionError)
      },
    )

    it(`spells the same bytes with one unused trailing bit set, as Buffer reads base64url (${respelling.source})`, async () => {
      const token = await issueFavorites(mode)
      expect(hexOfText(respelling.respell(token))).toBe(hexOfText(token))
    })
  })

  it.each(modes)(
    `decodes a %s token to the codec name "7", typed as that string, when idSet is allowed under the numeric key 7 (${VectorSource.PayloadCodecsSpec})`,
    async (mode) => {
      const result = await decode(await issueFavorites(mode), {
        ...favoritesDecoding,
        mode,
        codecs: { 7: idSet },
      })
      expectTypeOf(result.codec).toEqualTypeOf<'7'>()
      expect(result.codec).toBe('7')
    },
  )

  it.each(modes)(
    `decodes a %s token to the codec name "7", typed as that string, when the allowed codecs are declared with the numeric key 7 (${VectorSource.PayloadCodecsSpec})`,
    async (mode) => {
      const result = await decode<NumericNamedCodecValues>(await issueFavorites(mode), {
        ...favoritesDecoding,
        mode,
        codecs: { 7: idSet },
      })
      expectTypeOf(result.codec).toEqualTypeOf<'7'>()
      expect(result.codec).toBe('7')
    },
  )

  it.each(modes)(
    `decodes a %s token to the codec name "ids", typed as "7" or "ids", when bytes is allowed under 7 and idSet under ids (${VectorSource.PayloadCodecsSpec})`,
    async (mode) => {
      const result = await decode(await issueFavorites(mode), {
        ...favoritesDecoding,
        mode,
        codecs: { 7: bytes, ids: idSet },
      })
      expectTypeOf(result.codec).toEqualTypeOf<'7' | 'ids'>()
      expect(result.codec).toBe('ids')
    },
  )

  it.each(symbolNamedCodecs)(
    `rejects $label among the allowed codecs with a ${TypeError.name} before it reads the token or resolves the key ($source)`,
    async ({ alter, codecs }) => {
      const token = alter(await issueFavorites(favorites.mode))
      await expect(
        decode(token, { ...favoritesDecoding, codecs: codecs(), keys: keylessKeyring }),
      ).rejects.toEqual(new TypeError(codecNameMessage))
    },
  )

  it.each(duplicateCodecs)(
    `rejects $label among the allowed codecs with a ${TypeError.name} before it reads the token or resolves the key ($source)`,
    async ({ alter, codecs }) => {
      const token = alter(await issueFavorites(favorites.mode))
      await expect(
        decode(token, { ...favoritesDecoding, codecs: codecs(), keys: keylessKeyring }),
      ).rejects.toThrow(TypeError)
    },
  )
})
