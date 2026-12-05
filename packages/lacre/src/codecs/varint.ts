import { LACRE } from '#lacre/lacre.config.js'

export const encodeVarint = (value: number) => {
  const bytes: number[] = []
  let remaining = value
  while (remaining >= LACRE.varint.base) {
    bytes.push((remaining % LACRE.varint.base) | LACRE.varint.continuationBit)
    remaining = Math.floor(remaining / LACRE.varint.base)
  }
  bytes.push(remaining)
  return bytes
}

export const decodeVarints = (bytes: Uint8Array) => {
  const values: number[] = []
  let value = 0
  let scale = 1
  let length = 0
  for (const byte of bytes) {
    value += (byte & LACRE.varint.payloadMask) * scale
    length += 1
    const isOutOfRange = length > LACRE.varint.maxBytes || value > LACRE.varint.maxId
    if (isOutOfRange) {
      throw new RangeError('lacre: invalid varint')
    }
    const hasContinuation = Boolean(byte & LACRE.varint.continuationBit)
    if (hasContinuation) {
      scale *= LACRE.varint.base
      continue
    }
    const isNonMinimal = !byte && length > 1
    if (isNonMinimal) {
      throw new RangeError('lacre: non-minimal varint')
    }
    values.push(value)
    value = 0
    scale = 1
    length = 0
  }
  if (length) {
    throw new RangeError('lacre: truncated varint')
  }
  return values
}
