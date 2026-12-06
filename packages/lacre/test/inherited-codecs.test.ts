import { describe, expect, it } from 'vite-plus/test'
import { bytes } from '#lacre/codecs/bytes.js'
import { decode, encodeToken } from '#lacre/envelope.js'
import { UnknownCodecError } from '#lacre/errors.js'
import type { InheritedPropertyCase } from './fixtures.model.js'
import { fromHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'

const { context } = FIXTURES

const { ids, payloadHex, favorites, favoritesDecoding, favoritesEntry } = FIXTURES.envelope

const { inheritedProperties } = FIXTURES.codecsEnvelope

const allowedCodecNames = Object.keys(favoritesDecoding.codecs).join(', ')

const withInheritedProperty = async <Result>(
  { name, inherited }: InheritedPropertyCase,
  run: () => Promise<Result>,
) => {
  Object.defineProperty(Object.prototype, name, {
    ...inherited,
    enumerable: true,
    configurable: true,
  })
  try {
    return await run()
  } finally {
    Reflect.deleteProperty(Object.prototype, name)
  }
}

describe('decode while Object.prototype has an enumerable property', () => {
  it.each(inheritedProperties)(
    `decodes a genuine idSet token, with only ${allowedCodecNames} allowed, to its entry when the inherited "$name" is $label ($source)`,
    async (inheritedProperty) => {
      const token = await encodeToken(ids, favorites, context)
      expect(
        await withInheritedProperty(inheritedProperty, () => decode(token, favoritesDecoding)),
      ).toEqual(favoritesEntry)
    },
  )

  it.each(inheritedProperties)(
    `rejects a genuine bytes token, with only ${allowedCodecNames} allowed, with ${UnknownCodecError.name} when the inherited "$name" is $label ($source)`,
    async (inheritedProperty) => {
      const token = await encodeToken(fromHex(payloadHex), { ...favorites, codec: bytes }, context)
      await expect(
        withInheritedProperty(inheritedProperty, () => decode(token, favoritesDecoding)),
      ).rejects.toThrow(UnknownCodecError)
    },
  )
})
