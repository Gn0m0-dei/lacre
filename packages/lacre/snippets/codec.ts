// #region codec
import { type Codec, decode, encode, Mode } from '@gn0m0-dei/lacre'
// #endregion
import type { Keyring } from '@gn0m0-dei/lacre'

// #region codec
export enum SortDirection {
  Ascending = 0,
  Descending = 1,
}

export interface Cursor {
  readonly position: number
  readonly direction: SortDirection
}

const CURSOR = Object.freeze({
  id: 0x80,
  length: 5,
  positionOffset: 0,
  directionOffset: 4,
  maxPosition: 0xffffffff,
  directions: Object.freeze([SortDirection.Ascending, SortDirection.Descending]),
  messages: Object.freeze({
    position: 'invalid cursor position',
    direction: 'invalid cursor direction',
    length: 'invalid cursor length',
  }),
})

export const cursorCodec: Codec<Cursor> = {
  id: CURSOR.id,
  encode: ({ position, direction }) => {
    const isValidPosition =
      Number.isInteger(position) && position >= 0 && position <= CURSOR.maxPosition
    if (!isValidPosition) {
      throw new RangeError(CURSOR.messages.position)
    }
    if (!CURSOR.directions.includes(direction)) {
      throw new RangeError(CURSOR.messages.direction)
    }
    const output = new Uint8Array(CURSOR.length)
    const view = new DataView(output.buffer)
    view.setUint32(CURSOR.positionOffset, position)
    view.setUint8(CURSOR.directionOffset, direction)
    return output
  },
  decode: (bytes) => {
    if (bytes.length !== CURSOR.length) {
      throw new RangeError(CURSOR.messages.length)
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const directionByte = view.getUint8(CURSOR.directionOffset)
    const direction = CURSOR.directions.find((candidate) => candidate === directionByte)
    if (direction == null) {
      throw new RangeError(CURSOR.messages.direction)
    }
    return { position: view.getUint32(CURSOR.positionOffset), direction }
  },
}
// #endregion

export const codec = async (keys: Keyring) => {
  // #region codec
  const token = await encode(
    { position: 4200, direction: SortDirection.Descending },
    { codec: cursorCodec, mode: Mode.Sign, keys, purpose: 'next-page:orders' },
  )

  const result = await decode(token, {
    codecs: { cursor: cursorCodec },
    mode: Mode.Sign,
    keys,
    purpose: 'next-page:orders',
  })
  // #endregion
  return result
}
