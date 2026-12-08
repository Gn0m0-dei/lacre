// #region expiry
import { encode, idSet, Mode } from '@gn0m0-dei/lacre'
// #endregion
import type { Keyring } from '@gn0m0-dei/lacre'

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
