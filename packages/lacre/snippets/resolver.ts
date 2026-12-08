// #region resolver
import type { Keyring } from 'lacre'
// #endregion
import type { KeyLookup } from 'lacre'

export const resolver = (loadMasterKey: (keyId: number) => Promise<KeyLookup>) => {
  // #region resolver
  const keys: Keyring = {
    activeKeyId: 2,
    resolve: (keyId) => loadMasterKey(keyId),
  }
  // #endregion
  return keys
}
