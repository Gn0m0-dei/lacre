import { fromBase64Url, toBase64Url } from '#lacre/base64url.js'
import { concatBytes } from '#lacre/concat-bytes.js'
import type { ByteViewChange } from './fixtures.model.js'

const TOKENS = Object.freeze({ bitsPerByte: 8, appendedByte: 0x00 })

const mutate = (token: string, change: ByteViewChange) => {
  const bytes = fromBase64Url(token)
  change(new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength))
  return toBase64Url(bytes)
}

export const tokenBytes = (token: string) => fromBase64Url(token)

export const flipBit = (token: string, bit: number) =>
  mutate(token, (view) => {
    const offset = Math.floor(bit / TOKENS.bitsPerByte)
    view.setUint8(offset, view.getUint8(offset) ^ (1 << (bit % TOKENS.bitsPerByte)))
  })

export const setByte = (token: string, offset: number, value: number) =>
  mutate(token, (view) => {
    view.setUint8(offset, value)
  })

export const setUint32 = (token: string, offset: number, value: number) =>
  mutate(token, (view) => {
    view.setUint32(offset, value)
  })

export const truncateBytes = (token: string, length: number) =>
  toBase64Url(fromBase64Url(token).subarray(0, length))

export const appendByte = (token: string) =>
  toBase64Url(concatBytes(fromBase64Url(token), Uint8Array.of(TOKENS.appendedByte)))
