// #region generate-key
import { Buffer } from 'node:buffer'
// #endregion

export const generateKey = () => {
  // #region generate-key
  const masterKey = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url')
  // #endregion
  return masterKey
}
