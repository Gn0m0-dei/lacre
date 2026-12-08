// #region rotation
import { keyring } from '@gn0m0-dei/lacre'
// #endregion

export const rotation = (masterKey1: Uint8Array, masterKey2: Uint8Array) => {
  // #region rotation
  const keys = keyring({ active: 2, keys: { 1: masterKey1, 2: masterKey2 } })
  // #endregion
  return keys
}
