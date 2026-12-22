import { describe, expect, it } from 'vite-plus/test'
import { fromBase64Url, toBase64Url } from '#lacre/base64url.js'
import { concatBytes } from '#lacre/concat-bytes.js'
import { LacreErrorName } from '#lacre/lacre.model.js'
import { openWith, sealWith } from '#lacre/token.js'
import { mainKeyOf } from './token.adapter.js'
import { NOW, PASSPHRASE } from './token.fixtures.js'

const mainKey = mainKeyOf(PASSPHRASE)

const expiredToken = await sealWith(
  { id: '0190a6e2-7c3b-7d4e-8f50-61728394a5b6', page: 3 },
  { expiresIn: 1, purpose: 'invoice' },
  { mainKey, random: new Uint8Array(16).fill(7), now: NOW - 60 },
)

const bytes = fromBase64Url(expiredToken)

const failureOf = (altered: Uint8Array) =>
  openWith(toBase64Url(altered), { purpose: 'invoice' }, { mainKey, now: NOW }).then(
    () => 'opened',
    (error: Error) => error.name,
  )

const flipBit = (bit: number) => {
  const offset = Math.floor(bit / 8)
  return bytes.with(offset, (bytes.at(offset) ?? 0) ^ (1 << (bit % 8)))
}

describe('a token that is altered and expired', () => {
  it('fails as expired when nothing is altered', async () => {
    expect(await failureOf(bytes)).toBe(LacreErrorName.Expired)
  })

  it('fails with a version error when any of its four version bits is flipped', async () => {
    const failures = await Promise.all([4, 5, 6, 7].map((bit) => failureOf(flipBit(bit))))
    expect(new Set(failures)).toEqual(new Set([LacreErrorName.Version]))
  })

  it('is an invalid token when any other of its bits is flipped', async () => {
    const otherBits = Array.from({ length: bytes.length * 8 }, (_entry, bit) => bit).filter(
      (bit) => bit < 4 || bit > 7,
    )
    const failures = await Promise.all(otherBits.map((bit) => failureOf(flipBit(bit))))
    expect(new Set(failures)).toEqual(new Set([LacreErrorName.InvalidToken]))
  })

  it('is an invalid token when it is cut at any byte, or is one byte longer', async () => {
    const cuts = Array.from({ length: bytes.length }, (_entry, end) => bytes.subarray(0, end))
    const failures = await Promise.all(
      [...cuts, concatBytes(bytes, new Uint8Array(1))].map(failureOf),
    )
    expect(new Set(failures)).toEqual(new Set([LacreErrorName.InvalidToken]))
  })
})
