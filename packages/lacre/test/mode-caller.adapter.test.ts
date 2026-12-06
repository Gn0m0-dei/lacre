import { describe, expect, it } from 'vite-plus/test'
import { Mode } from '#lacre/lacre.model.js'
import { FIXTURES } from './lacre.fixtures.js'
import { decodeInMode, encodeInMode } from './mode-caller.adapter.js'

const { ids, favorites, favoritesDecoding, favoritesEntry, knownTokens } = FIXTURES.envelope

const { validModes } = FIXTURES.envelope.invalidModes

const signKnownTokens = knownTokens.filter((known) => known.mode === Mode.Sign)

const sealKnownTokens = knownTokens.filter((known) => known.mode === Mode.Seal)

describe('mode caller adapter', () => {
  it.each(signKnownTokens)(
    `encodes the ids to the $mode known token when it builds ${validModes[Mode.Sign].label} as the mode in place of the ${Mode.Seal} option ($source)`,
    async ({ token }) => {
      expect(
        await encodeInMode(ids, { ...favorites, mode: Mode.Seal }, validModes[Mode.Sign].script),
      ).toBe(token)
    },
  )

  it.each(sealKnownTokens)(
    `decodes the $mode known token when it builds ${validModes[Mode.Seal].label} as the mode in place of the ${Mode.Sign} option ($source)`,
    async ({ token }) => {
      expect(
        await decodeInMode(
          token,
          { ...favoritesDecoding, mode: Mode.Sign },
          validModes[Mode.Seal].script,
        ),
      ).toEqual(favoritesEntry)
    },
  )
})
