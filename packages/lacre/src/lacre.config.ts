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
})
