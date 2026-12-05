import {
  ExpiredError,
  PaddingOverflowError,
  TamperedError,
  UnknownCodecError,
  UnknownKeyError,
  VersionError,
} from '#lacre/errors.js'
import { VectorSource } from './fixtures.model.js'
import type { Fixtures } from './fixtures.model.js'

const maxPropertyBytes = 512

export const FIXTURES = Object.freeze<Fixtures>({
  errors: [
    {
      create: (options) => new TamperedError(options),
      name: 'TamperedError',
      message: 'lacre: invalid token',
    },
    {
      create: (options) => new ExpiredError(options),
      name: 'ExpiredError',
      message: 'lacre: token expired',
    },
    {
      create: (options) => new UnknownKeyError(options),
      name: 'UnknownKeyError',
      message: 'lacre: unknown key',
    },
    {
      create: (options) => new UnknownCodecError(options),
      name: 'UnknownCodecError',
      message: 'lacre: codec not allowed',
    },
    {
      create: (options) => new VersionError(options),
      name: 'VersionError',
      message: 'lacre: unsupported token version',
    },
    {
      create: (options) => new PaddingOverflowError(options),
      name: 'PaddingOverflowError',
      message: 'lacre: payload larger than the largest padding bucket',
    },
  ],
  base64url: {
    roundTripLengths: Array.from({ length: 65 }, (_entry, length) => length),
    largeLength: 100_000,
    knownAnswers: [
      { source: VectorSource.Rfc4648Section10, hex: '', text: '' },
      { source: VectorSource.Rfc4648Section10, hex: '66', text: 'Zg' },
      { source: VectorSource.Rfc4648Section10, hex: '666f', text: 'Zm8' },
      { source: VectorSource.Rfc4648Section10, hex: '666f6f', text: 'Zm9v' },
      { source: VectorSource.Rfc4648Section10, hex: '666f6f62', text: 'Zm9vYg' },
      { source: VectorSource.Rfc4648Section10, hex: '666f6f6261', text: 'Zm9vYmE' },
      { source: VectorSource.Rfc4648Section10, hex: '666f6f626172', text: 'Zm9vYmFy' },
      { source: VectorSource.Rfc4648Section5Alphabet, hex: 'fbffbf', text: '-_-_' },
    ],
    nonCanonicalTexts: [
      'YQ==',
      'YQ=',
      'YWJj=',
      'Y Q',
      'YQ\n',
      'Y\tQ',
      'YQ\r',
      'Y\fQ',
      'Y+Q',
      'Y/Q',
      'YR',
      'YWJ',
      'Y',
      'YQ.',
      'YQé',
      'YQ\u0100',
      'YQ😀',
      'YQ\uD800',
    ],
    urlSafeText: /^[A-Za-z0-9_-]*$/,
    blockLength: 4,
    invalidLengthRemainder: 1,
    maxPropertyBytes,
    maxPropertyTextLength: 12,
    propertyTextUnits: Array.from(
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_=+/ .\n\t\r\fé\u0100😀\uD800',
    ),
  },
  hex: {
    invalidTexts: ['abc', 'zz', '05 06', '05 06 4a'],
    maxPropertyBytes,
  },
})
