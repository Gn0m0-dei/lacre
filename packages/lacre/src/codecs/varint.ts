import { LACRE } from '#lacre/lacre.config.js'
import type { VarintReading } from '#lacre/lacre.model.js'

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

const buildVarintReading = (values: number[]) => {
  const reading: VarintReading = { values, value: 0, scale: 1, length: 0 }
  return reading
}

const readVarintByte = (reading: VarintReading, byte: number) => {
  const value = reading.value + (byte & LACRE.varint.payloadMask) * reading.scale
  const length = reading.length + 1
  const isOutOfRange = length > LACRE.varint.maxBytes || value > LACRE.varint.maxId
  if (isOutOfRange) {
    throw new RangeError('lacre: invalid varint')
  }
  const hasContinuation = Boolean(byte & LACRE.varint.continuationBit)
  if (hasContinuation) {
    const continued: VarintReading = {
      values: reading.values,
      value,
      scale: reading.scale * LACRE.varint.base,
      length,
    }
    return continued
  }
  const isNonMinimal = !byte && length > 1
  if (isNonMinimal) {
    throw new RangeError('lacre: non-minimal varint')
  }
  reading.values.push(value)
  return buildVarintReading(reading.values)
}

export const decodeVarints = (bytes: Uint8Array) => {
  const { values, length } = bytes.reduce(readVarintByte, buildVarintReading([]))
  if (length) {
    throw new RangeError('lacre: truncated varint')
  }
  return values
}
