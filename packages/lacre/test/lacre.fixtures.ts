import { Buffer } from 'node:buffer'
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
    invalidBytes: [-1, 256, 1.5, Number.NaN],
    maxByte: 0xff,
  },
  idSet: {
    codecId: { source: VectorSource.PayloadCodecsSpec, id: 0x01 },
    knownAnswers: [
      { source: VectorSource.PayloadCodecsSpec, ids: [5, 12, 87], hex: '05064a' },
      { source: VectorSource.PayloadCodecsSpec, ids: [], hex: '' },
      { source: VectorSource.Leb128ByHand, ids: [0], hex: '00' },
      { source: VectorSource.Leb128ByHand, ids: [0, 1], hex: '0000' },
      { source: VectorSource.Leb128ByHand, ids: [127], hex: '7f' },
      { source: VectorSource.Leb128ByHand, ids: [128], hex: '8001' },
      { source: VectorSource.Leb128ByHand, ids: [16_383], hex: 'ff7f' },
      { source: VectorSource.Leb128ByHand, ids: [16_384], hex: '808001' },
      {
        source: VectorSource.Leb128ByHand,
        ids: [Number.MAX_SAFE_INTEGER],
        hex: 'ffffffffffffff0f',
      },
      {
        source: VectorSource.Leb128ByHand,
        ids: [0, Number.MAX_SAFE_INTEGER],
        hex: '00feffffffffffff0f',
      },
    ],
    unsorted: [12, 87, 5, 12],
    sortedUnique: [5, 12, 87],
    maxSafeId: Number.MAX_SAFE_INTEGER,
    maxSafeIdBytes: 8,
    sizeBoundaryIds: [0, 1, 2, 127, 128, 129, 16_383, 16_384, 1_000_000, 2 ** 32, 2 ** 40],
    invalidIds: [
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
    ],
    sparseIdLists: [
      { label: '5, a hole, then 9', ids: new Array<number>(3).fill(5, 0, 1).fill(9, 2, 3) },
      { label: 'of two holes', ids: new Array<number>(2) },
    ],
    nonCanonicalPayloads: [
      { label: 'a non-minimal varint', source: VectorSource.PayloadCodecsSpec, hex: '8500' },
      { label: 'a truncated varint', source: VectorSource.PayloadCodecsSpec, hex: '80' },
      { label: 'a truncated varint after an id', source: VectorSource.Leb128ByHand, hex: '05ff' },
      {
        label: 'a 9-byte varint worth 2^56',
        source: VectorSource.Leb128ByHand,
        hex: '808080808080808001',
      },
      {
        label: 'a 151-byte varint (scale overflow)',
        source: VectorSource.Leb128ByHand,
        hex: `${'80'.repeat(150)}01`,
      },
      {
        label: 'an id of exactly 2^53',
        source: VectorSource.Leb128ByHand,
        hex: '8080808080808010',
      },
      {
        label: 'a running id above 2^53 - 1',
        source: VectorSource.Leb128ByHand,
        hex: 'ffffffffffffff0f00',
      },
    ],
    reference: {
      varintHex: /(?:[89a-f][0-9a-f])*[0-7][0-9a-f]/g,
      continuationByte: 0x80,
      payloadMask: 0x7f,
      base: 128n,
      maxBytes: 8,
      nonMinimalEnding: 0x00,
      maxId: 2n ** 53n - 1n,
    },
    nearBoundarySpan: 1024,
    smallIdMax: 300,
    maxPropertyIds: 64,
    maxPropertyPayloadBytes: 32,
    maxPropertySuffixBytes: 4,
  },
  bytes: {
    codecId: { source: VectorSource.PayloadCodecsSpec, id: 0x02 },
    knownAnswers: [
      { source: VectorSource.PayloadCodecsSpec, hex: '' },
      { source: VectorSource.PayloadCodecsSpecIdentityRule, hex: '00ff10' },
    ],
    viewCases: [
      { label: 'Uint8Array view', allocate: (bytes) => Uint8Array.from(bytes) },
      { label: 'Node Buffer view', allocate: (bytes) => Buffer.from(bytes) },
    ],
    maxPropertyBytes,
    maxPropertyMarginBytes: 16,
  },
})
