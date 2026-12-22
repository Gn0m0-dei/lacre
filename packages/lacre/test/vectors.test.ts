import { isDeepStrictEqual } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { concatBytes } from '#lacre/concat-bytes.js'
import type { OpenOptions } from '#lacre/lacre.model.js'
import { openWith, sealWith } from '#lacre/token.js'
import { encodeValue } from '#lacre/value-writer.js'
import { fromHex, toHex } from './hex.utils.js'
import { lacreOf, mainKeyOf, readVectors } from './token.adapter.js'
import { NOW } from './token.fixtures.js'
import type { NegativeVector, PositiveVector } from './token.model.js'
import { throughJson } from './value.adapter.js'

const { positive, negative } = readVectors()

const openOptionsOf = ({ purpose }: PositiveVector | NegativeVector) => {
  const options: OpenOptions = purpose === undefined ? {} : { purpose }
  return options
}

const sealVector = (vector: PositiveVector) => {
  const { value, passphrase, random, expiresAt } = vector
  const mainKey = mainKeyOf(passphrase)
  const options = openOptionsOf(vector)
  return expiresAt === undefined
    ? sealWith(value, options, { mainKey, random: fromHex(random), now: NOW })
    : sealWith(
        value,
        { ...options, expiresIn: 1 },
        { mainKey, random: fromHex(random), now: expiresAt - 1 },
      )
}

const openedOf = ({ value, expiresAt }: PositiveVector) =>
  expiresAt === undefined
    ? { value: throughJson(value) }
    : { value: throughJson(value), expiresAt: new Date(expiresAt * 1000) }

describe('the positive vectors', () => {
  it.each(positive)('$name has the content of its value and expiry', (vector) => {
    const { value, expiresAt = null, content } = vector
    expect(toHex(concatBytes(encodeValue(expiresAt), encodeValue(value)))).toBe(content)
  })

  it.each(positive)('$name is sealed to its token', async (vector) => {
    expect(await sealVector(vector)).toBe(vector.token)
  })

  it.each(positive)('$name opens up to the second of its expiry', async (vector) => {
    const { passphrase, token, expiresAt: now = NOW } = vector
    const opened = await openWith(token, openOptionsOf(vector), {
      mainKey: mainKeyOf(passphrase),
      now,
    })
    expect(isDeepStrictEqual(opened, openedOf(vector))).toBe(true)
  })
})

describe('the negative vectors', () => {
  it.each(negative)('$name fails with $error', async (vector) => {
    const { passphrase, token, now = NOW, error } = vector
    await expect(
      openWith(token, openOptionsOf(vector), { mainKey: mainKeyOf(passphrase), now }),
    ).rejects.toMatchObject({ name: error })
  })
})

describe('the vectors through the public open', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each(positive)('$name opens until the last instant of its expiry', async (vector) => {
    const { passphrase, token, expiresAt = NOW } = vector
    vi.setSystemTime(expiresAt * 1000 + 999)
    const opened = await lacreOf(passphrase).open(token, openOptionsOf(vector))
    expect(isDeepStrictEqual(opened, openedOf(vector))).toBe(true)
  })

  it.each(negative)('$name fails with $error', async (vector) => {
    const { passphrase, token, now = NOW, error } = vector
    vi.setSystemTime(now * 1000)
    await expect(lacreOf(passphrase).open(token, openOptionsOf(vector))).rejects.toMatchObject({
      name: error,
    })
  })
})
