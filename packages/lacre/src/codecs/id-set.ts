import { LACRE } from '#lacre/lacre.config.js'
import { BuiltinCodecId, type Codec, type IdGaps } from '#lacre/lacre.model.js'
import { decodeVarints, encodeVarint } from './varint.js'

const assertId = (id: number) => {
  const isValidId = Number.isSafeInteger(id) && id >= 0
  if (!isValidId) {
    throw new RangeError('lacre: ids must be integers from 0 to 2^53 - 1')
  }
}

const buildIdGaps = (gaps: number[], next: number) => {
  const idGaps: IdGaps = { gaps, next }
  return idGaps
}

const appendGap = ({ gaps, next }: IdGaps, id: number) => {
  gaps.push(id - next)
  return buildIdGaps(gaps, id + 1)
}

const appendId = (ids: number[], gap: number) => {
  const next = (ids.at(-1) ?? -1) + 1
  const id = next + gap
  if (id > LACRE.varint.maxId) {
    throw new RangeError('lacre: id above 2^53 - 1')
  }
  ids.push(id)
  return ids
}

export const idSet: Codec<readonly number[]> = {
  id: BuiltinCodecId.IdSet,
  encode: (ids) => {
    const uniqueIds = [...new Set(ids)]
    uniqueIds.forEach(assertId)
    const { gaps } = uniqueIds
      .toSorted((left, right) => left - right)
      .reduce(appendGap, buildIdGaps([], 0))
    return Uint8Array.from(gaps.flatMap(encodeVarint))
  },
  decode: (bytes) => {
    const ids: number[] = []
    return decodeVarints(bytes).reduce(appendId, ids)
  },
}
