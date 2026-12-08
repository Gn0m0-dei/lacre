import { Mode } from '@gn0m0-dei/lacre'

export const LATENCY = Object.freeze({
  warmupRuns: 500,
  measuredRuns: 5_000,
  microsecondsPerMillisecond: 1_000,
  meanFormat: Object.freeze({ minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  operationHeader: 'Operation',
  meanHeader: 'Mean (µs)',
  caption: Object.freeze({
    title: 'lacre latency per operation',
    idsSuffix: ' ids',
    runsSeparator: ' runs after ',
    warmupSuffix: ' warm-up runs',
    runtimePrefix: 'Node ',
    separator: ', ',
  }),
  derivation: Object.freeze({
    keyFormat: 'raw',
    hkdf: 'HKDF',
    hash: 'SHA-256',
    hmac: 'HMAC',
    aesGcm: 'AES-GCM',
    deriveBitsUsage: 'deriveBits',
    signUsage: 'sign',
    encryptUsage: 'encrypt',
    infoPrefix: 'lacre-v1',
    infoSeparator: 0x00,
    wireModes: Object.freeze({ [Mode.Sign]: 0x00, [Mode.Seal]: 0x01 }),
    subkeyBits: 256,
  }),
})
