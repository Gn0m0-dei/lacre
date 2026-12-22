import { drawRandom } from './crypto.js'
import { LACRE } from './lacre.config.js'
import type { Lacre, LacreOptions } from './lacre.model.js'
import { assertPassphrase, deriveMainKey } from './passphrase.js'
import { openWith, sealWith } from './token.js'

const nowInSeconds = () => Math.floor(Date.now() / LACRE.expiry.millisecondsPerSecond)

export const createLacre = ({ passphrase }: LacreOptions): Lacre => {
  const mainKey = deriveMainKey(assertPassphrase(passphrase))
  mainKey.catch(() => {})
  return {
    seal: async (value, options = {}) =>
      sealWith(value, options, { mainKey, random: drawRandom(), now: nowInSeconds() }),
    open: async (token, options = {}) => openWith(token, options, { mainKey, now: nowInSeconds() }),
  }
}
