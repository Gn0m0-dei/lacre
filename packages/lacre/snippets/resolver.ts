// #region resolver
import type { Keyring } from '@gn0m0-dei/lacre'
// #endregion
import type { KeyLookup } from '@gn0m0-dei/lacre'

export const resolver = (loadMasterKey: (keyId: number) => Promise<KeyLookup>) => {
  // #region resolver
  const keys: Keyring = {
    activeKeyId: 2,
    resolve: (keyId) => loadMasterKey(keyId),
  }
  // #endregion
  return keys
}
