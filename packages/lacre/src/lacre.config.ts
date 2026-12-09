import { Mode, type SubkeyUse, WireMode } from './lacre.model.js'

const CRYPTO = Object.freeze({
  hash: 'SHA-256',
  hkdf: 'HKDF',
  hmac: 'HMAC',
  aesGcm: 'AES-GCM',
  keyFormat: 'raw',
  usage: Object.freeze({
    deriveKey: 'deriveKey',
    sign: 'sign',
    encrypt: 'encrypt',
    decrypt: 'decrypt',
  }),
  subkeyBits: 256,
  gcmTagBits: 128,
  infoPrefix: 'lacre-v1',
  infoSeparator: 0x00,
})

const SIGN_SUBKEY: SubkeyUse = Object.freeze({
  algorithm: { name: CRYPTO.hmac, hash: CRYPTO.hash, length: CRYPTO.subkeyBits },
  usages: [CRYPTO.usage.sign],
})

const SEAL_SUBKEY: SubkeyUse = Object.freeze({
  algorithm: { name: CRYPTO.aesGcm, length: CRYPTO.subkeyBits },
  usages: [CRYPTO.usage.encrypt, CRYPTO.usage.decrypt],
})

export const LACRE = Object.freeze({
  errorMessages: Object.freeze({
    tampered: 'lacre: invalid token',
    expired: 'lacre: token expired',
    unknownKey: 'lacre: unknown key',
    unknownCodec: 'lacre: codec not allowed',
    version: 'lacre: unsupported token version',
    paddingOverflow: 'lacre: payload larger than the largest padding bucket',
  }),
  base64url: Object.freeze({
    alphabet: /^[A-Za-z0-9_-]*$/,
    trailingPadding: /=+$/,
    blockLength: 4,
    invalidRemainder: 1,
    standardPlus: '+',
    standardSlash: '/',
    urlMinus: '-',
    urlUnderscore: '_',
  }),
  varint: Object.freeze({
    base: 128,
    continuationBit: 0x80,
    payloadMask: 0x7f,
    maxBytes: 8,
    maxId: Number.MAX_SAFE_INTEGER,
  }),
  padding: Object.freeze({ marker: 0x80, markerLength: 1, maxBucketSize: 65_536 }),
  format: Object.freeze({
    version: 1,
    baseHeaderLength: 3,
    expiryLength: 4,
    tagLength: 16,
    keyLength: 32,
    minKeyId: 0,
    maxKeyId: 255,
    minPurposeBytes: 1,
    maxPurposeBytes: 255,
    minCodecId: 1,
    maxCodecId: 255,
    maxExpiry: 0xffffffff,
  }),
  layout: Object.freeze({
    first: 0,
    keyId: 1,
    codecId: 2,
    expiry: 3,
    versionShift: 4,
    modeShift: 2,
    modeMask: 0b11,
  }),
  modes: Object.freeze({
    [Mode.Sign]: Object.freeze({ wireMode: WireMode.Sign, nonceLength: 0, subkey: SIGN_SUBKEY }),
    [Mode.Seal]: Object.freeze({ wireMode: WireMode.Seal, nonceLength: 12, subkey: SEAL_SUBKEY }),
  }),
  crypto: CRYPTO,
  envelope: Object.freeze({
    millisecondsPerSecond: 1000,
    defaultClockTolerance: 0,
    loneSurrogate: /\p{Surrogate}/u,
  }),
})
