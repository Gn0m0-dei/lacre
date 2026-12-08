// #region expiry
import { encode, idSet, Mode } from 'lacre'
// #endregion
import type { Keyring } from 'lacre'

export const expiry = async (keys: Keyring) => {
  // #region expiry
  const token = await encode([5, 12, 87], {
    codec: idSet,
    mode: Mode.Seal,
    keys,
    purpose: 'favorites',
    expiresIn: 7 * 24 * 60 * 60,
  })
  // #endregion
  return token
}
