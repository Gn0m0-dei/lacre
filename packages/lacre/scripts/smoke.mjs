import { decode, encode, idSet, keyring, Mode } from '@gn0m0-dei/lacre'

const keys = keyring({ active: 1, keys: { 1: crypto.getRandomValues(new Uint8Array(32)) } })

for (const mode of [Mode.Sign, Mode.Seal]) {
  const token = await encode([87, 5, 12], { codec: idSet, mode, keys, purpose: 'smoke' })
  const result = await decode(token, { codecs: { ids: idSet }, mode, keys, purpose: 'smoke' })
  if (result.value.join(',') !== '5,12,87') {
    throw new Error(`lacre smoke test failed in ${mode} mode`)
  }
}

console.log('lacre smoke test passed')
