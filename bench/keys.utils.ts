import { keyring } from '@gn0m0-dei/lacre'
import { BENCH } from './bench.config.js'

const { demoKey } = BENCH

export const demoMasterKey = () => new Uint8Array(demoKey.length)

export const demoKeys = () =>
  keyring({ active: demoKey.id, keys: { [demoKey.id]: demoMasterKey() } })
