const HEX = Object.freeze({
  radix: 16,
  width: 2,
  fill: '0',
  pair: /.{2}/g,
  digitPairs: /^(?:[0-9a-f]{2})*$/i,
  invalidMessage: 'fromHex: expected an even number of hex digits and nothing else',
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
