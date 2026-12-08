// #region reissue
import { decode, encode, idSet, Mode } from '@gn0m0-dei/lacre'
// #endregion
import type { Keyring } from '@gn0m0-dei/lacre'

export const reissue = (keys: Keyring) => {
  // #region reissue
  const options = { mode: Mode.Seal, keys, purpose: 'favorites' }

  const currentToken = async (token: string) => {
    const result = await decode(token, { ...options, codecs: { favorites: idSet } })
    if (result.keyId !== keys.activeKeyId) {
      return encode(result.value, { ...options, codec: idSet, expiresIn: 7 * 24 * 60 * 60 })
    }
    return token
  }
  // #endregion
  return currentToken
}
