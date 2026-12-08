// #region codecs
import { bytes, decode, idSet, Mode } from '@gn0m0-dei/lacre'
// #endregion
import type { Keyring } from '@gn0m0-dei/lacre'

export const codecs = async (
  keys: Keyring,
  token: string,
  parseLegacyFavorites: (legacy: Uint8Array) => readonly number[],
) => {
  // #region codecs
  const result = await decode(token, {
    codecs: { favorites: idSet, legacy: bytes },
    mode: Mode.Seal,
    keys,
    purpose: 'favorites',
  })
  const favorites = result.codec === 'legacy' ? parseLegacyFavorites(result.value) : result.value
  // #endregion
  return { codec: result.codec, favorites }
}
