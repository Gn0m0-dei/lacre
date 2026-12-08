// #region padding
import { encode, idSet, Mode } from 'lacre'
// #endregion
import type { Keyring } from 'lacre'

export const padding = async (keys: Keyring) => {
  // #region padding
  const token = await encode([5, 12, 87], {
    codec: idSet,
    mode: Mode.Seal,
    keys,
    purpose: 'favorites',
    pad: [64, 128, 256],
  })
  // #endregion
  return token
}
