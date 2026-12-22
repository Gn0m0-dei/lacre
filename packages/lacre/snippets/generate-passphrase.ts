// #region generate-passphrase
import { Buffer } from 'node:buffer'
// #endregion

export const generatePassphrase = () => {
  // #region generate-passphrase
  const random = crypto.getRandomValues(new Uint8Array(32))
  console.log(Buffer.from(random).toString('base64url'))
  // #endregion
}
