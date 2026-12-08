// #region resolver
import type { KeyLookup, Keyring } from 'lacre'
// #endregion

export const resolver = (loadMasterKey: (keyId: number) => Promise<KeyLookup>) => {
  // #region resolver
  const keys: Keyring = {
    activeKeyId: 2,
    resolve: (keyId) => loadMasterKey(keyId),
  }
  // #endregion
  return keys
}
