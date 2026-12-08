// #region quick-start
import { Buffer } from 'node:buffer'
import { decode, encode, idSet, keyring, Mode } from '@gn0m0-dei/lacre'
// #endregion

export const quickStart = async () => {
  // #region quick-start
  const masterKey = Buffer.from(process.env.LACRE_MASTER_KEY ?? '', 'base64url')
  const keys = keyring({ active: 1, keys: { 1: masterKey } })

  const token = await encode([5, 12, 87], {
    codec: idSet,
    mode: Mode.Seal,
    keys,
    purpose: 'favorites',
  })

  const result = await decode(token, {
    codecs: { favorites: idSet },
    mode: Mode.Seal,
    keys,
    purpose: 'favorites',
  })
  // #endregion
  return result
}
