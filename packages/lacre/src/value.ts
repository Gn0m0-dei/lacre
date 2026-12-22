import { LACRE } from './lacre.config.js'

export const isUuidText = (text: string) => LACRE.uuid.text.test(text)

const compareBytes = (left: Uint8Array, right: Uint8Array) =>
  left.reduce((order, byte, index) => order || byte - (right[index] ?? 0), 0)

export const compareKeys = (left: Uint8Array, right: Uint8Array) =>
  left.length - right.length || compareBytes(left, right)

export const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
