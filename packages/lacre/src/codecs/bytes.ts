import { BuiltinCodecId, type Codec } from '#lacre/lacre.model.js'

export const bytes: Codec<Uint8Array> = {
  id: BuiltinCodecId.Bytes,
  encode: (value) => Uint8Array.from(value),
  decode: (payload) => Uint8Array.from(payload),
}
