import { describe, expect, it } from 'vite-plus/test'
import { Mode } from '#lacre/lacre.model.js'
import { FIXTURES } from './lacre.fixtures.js'
import { decodeInMode, encodeInMode } from './mode-caller.adapter.js'

const { ids, favorites, favoritesDecoding, knownTokens, invalidModes } = FIXTURES.envelope

const { source, rejection, modes, invalidPurpose, resolutionCounter, resolutionsBeforeRejection } =
  invalidModes

const validModes = Object.values(Mode).join(' nor ')

describe(`a mode that is neither ${validModes}`, () => {
  it.each(modes)(
    `makes encode reject with a ${rejection.constructor.name} "${rejection.message}" for $label (${source})`,
    async ({ script }) => {
      await expect(encodeInMode(ids, favorites, script)).rejects.toMatchObject(rejection)
    },
  )

  it.each(modes)(
    `makes encode reject before it calls the resolver for $label (${source})`,
    async ({ script }) => {
      const counter = resolutionCounter()
      await Promise.allSettled([encodeInMode(ids, { ...favorites, keys: counter.keys }, script)])
      expect(counter.resolutions()).toBe(resolutionsBeforeRejection)
    },
  )

  it.each(modes)(
    `makes encode report $label before an invalid purpose (${source})`,
    async ({ script }) => {
      await expect(
        encodeInMode(ids, { ...favorites, purpose: invalidPurpose }, script),
      ).rejects.toMatchObject(rejection)
    },
  )

  describe.each(knownTokens)('with the $mode known token', ({ token }) => {
    it.each(modes)(
      `makes decode reject with a ${rejection.constructor.name} "${rejection.message}" for $label (${source})`,
      async ({ script }) => {
        await expect(decodeInMode(token, favoritesDecoding, script)).rejects.toMatchObject(
          rejection,
        )
      },
    )

    it.each(modes)(
      `makes decode report $label before an invalid purpose (${source})`,
      async ({ script }) => {
        await expect(
          decodeInMode(token, { ...favoritesDecoding, purpose: invalidPurpose }, script),
        ).rejects.toMatchObject(rejection)
      },
    )
  })
})
