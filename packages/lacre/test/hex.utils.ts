const HEX = Object.freeze({
  radix: 16,
  width: 2,
  fill: '0',
  bytePrefix: '0x',
  maxByte: 0xff,
  pair: /.{2}/g,
  digitPairs: /^(?:[0-9a-f]{2})*$/i,
  invalidMessage: 'fromHex: expected an even number of hex digits and nothing else',
  invalidByteMessage: 'toHexByte: expected an integer from 0 to 255',
})

export const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(HEX.radix).padStart(HEX.width, HEX.fill)).join('')

export const fromHex = (hex: string) => {
  const isHex = HEX.digitPairs.test(hex)
  if (!isHex) {
    throw new RangeError(HEX.invalidMessage)
  }
  return Uint8Array.from(hex.match(HEX.pair) ?? [], (pair) => Number.parseInt(pair, HEX.radix))
}

export const toHexByte = (byte: number) => {
  const isByte = Number.isInteger(byte) && byte >= 0 && byte <= HEX.maxByte
  if (!isByte) {
    throw new RangeError(HEX.invalidByteMessage)
  }
  return `${HEX.bytePrefix}${toHex(Uint8Array.of(byte))}`
}

export const sequenceBytes = (length: number, start: number) =>
  Uint8Array.from({ length }, (_entry, index) => start + index)
