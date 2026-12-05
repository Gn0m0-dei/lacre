import { LACRE } from '#lacre/lacre.config.js'
import { BuiltinCodecId, type Codec } from '#lacre/lacre.model.js'
import { decodeVarints, encodeVarint } from './varint.js'

const assertId = (id: number) => {
  const isValidId = Number.isSafeInteger(id) && id >= 0
  if (!isValidId) {
    throw new RangeError('lacre: ids must be integers from 0 to 2^53 - 1')
  }
}

export const idSet: Codec<readonly number[]> = {
  id: BuiltinCodecId.IdSet,
  encode: (ids) => {
    const uniqueIds = [...new Set(ids)]
    uniqueIds.forEach(assertId)
    const output: number[] = []
    let next = 0
    for (const id of uniqueIds.sort((left, right) => left - right)) {
      output.push(...encodeVarint(id - next))
      next = id + 1
    }
    return Uint8Array.from(output)
  },
  decode: (bytes) => {
    const ids: number[] = []
    let next = 0
    for (const gap of decodeVarints(bytes)) {
      const id = next + gap
      if (id > LACRE.varint.maxId) {
        throw new RangeError('lacre: id above 2^53 - 1')
      }
      ids.push(id)
      next = id + 1
    }
    return ids
  },
}
