import {
  ExpiredError,
  PaddingOverflowError,
  TamperedError,
  UnknownCodecError,
  UnknownKeyError,
  VersionError,
} from '#lacre/errors.js'
import type { Fixtures } from './fixtures.model.js'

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
})
