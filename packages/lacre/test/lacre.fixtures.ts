import { Buffer } from 'node:buffer'
import { format, inspect, type InspectOptions } from 'node:util'
import { bytes } from '#lacre/codecs/bytes.js'
import { idSet } from '#lacre/codecs/id-set.js'
import {
  ExpiredError,
  PaddingOverflowError,
  TamperedError,
  UnknownCodecError,
  UnknownKeyError,
  VersionError,
} from '#lacre/errors.js'
import { keyring } from '#lacre/keyring.js'
import {
  type Codec,
  type CodecRecord,
  type KeyLookup,
  type Keyring,
  LacreErrorName,
  Mode,
} from '#lacre/index.js'
import { VectorCodec } from '#scripts/vectors.model.js'
import { cursorCodec } from '#snippets/codec.js'
import {
  AlterationKind,
  AlterationOutcome,
  IssuedToken,
  SortDirection,
  VectorSource,
  VectorTokenOriginKind,
} from './fixtures.model.js'
import type {
  AlteredVectorToken,
  AttemptChange,
  ByteViewCase,
  BytesVectorCase,
  BytesVectorToken,
  CodecRejectionShape,
  Cursor,
  DuplicateCodecValues,
  Fixtures,
  IdReadCounter,
  IdSetVectorCase,
  ModeScript,
  PaddingRejectionCase,
  PayloadRejectionCase,
  PositiveVectorCase,
  ReferenceTokenInput,
  ReferenceVectorToken,
  RejectionShape,
  ResolutionCounter,
  SymbolNamedCodecValues,
  TamperingCase,
  TokenAlteration,
  TokenAlterationCase,
  ToleranceCase,
} from './fixtures.model.js'
import { fromHex, sequenceBytes } from './hex.utils.js'
import {
  appendByte,
  flipBit,
  setByte,
  setUint32,
  tokenBytes,
  truncateBytes,
} from './tokens.utils.js'

const maxPropertyBytes = 512
const tagLength = 16
const sealNonceLength = 12
const baseHeaderLength = 3
const wireModes: Readonly<Record<Mode, number>> = { [Mode.Sign]: 0, [Mode.Seal]: 1 }
const purpose = 'favorites'
const uint8ArrayView: ByteViewCase = {
  label: 'Uint8Array view',
  allocate: (bytes) => Uint8Array.from(bytes),
}
const nodeBufferView: ByteViewCase = {
  label: 'Node Buffer view',
  allocate: (bytes) => Buffer.from(bytes),
}
const sharedArrayBufferView: ByteViewCase = {
  label: 'SharedArrayBuffer view',
  allocate: (bytes) => {
    const shared = new Uint8Array(new SharedArrayBuffer(bytes.length))
    shared.set(bytes)
    return shared
  },
}
const masterKey1 = sequenceBytes(32, 0x00)
const masterKey2 = sequenceBytes(32, 0x20)
const firstKeyId = 1
const standardKeyring = keyring({ active: firstKeyId, keys: { 1: masterKey1, 2: masterKey2 } })
const rotatedActiveKeyId = 2
const rotatedKeyring = keyring({
  active: rotatedActiveKeyId,
  keys: { 1: masterKey1, 2: masterKey2 },
})
const revokedKeyring = keyring({ active: rotatedActiveKeyId, keys: { 2: masterKey2 } })
const favoriteIds: readonly number[] = [5, 12, 87]
const favoritePayloadHex = '05064a'
const maxTwoBytePurpose = 'ñ'.repeat(127).concat('a')
const otherPurpose = 'unsubscribe'
const signTokenText = 'EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA'
const claimedByteTag: ReadonlyMap<PropertyKey, string> = new Map([
  [Symbol.toStringTag, Uint8Array.name],
])
const otherModes: Readonly<Record<Mode, Mode>> = { [Mode.Sign]: Mode.Seal, [Mode.Seal]: Mode.Sign }
const idSetCodecId = 0x01
const bytesCodecId = 0x02
const firstApplicationCodecId = 0x80
const emptyApplicationCodec: Codec<readonly number[]> = {
  id: firstApplicationCodecId,
  encode: () => new Uint8Array(),
  decode: () => [],
}
const signSubkeyHex = '8937be97a61139c76d3a1747b3e359b5c19c4b0c43578e70e54e0834a7b1c24d'
const sealSubkeyHex = '7c8573634da479186af825bbd13f4dac8c43b902db67e1ab3018e53183a184b1'
const issueTime = 1_767_225_600
const maxExpiry = 0xffffffff
const lifetime = 60
const signExpiringHeaderHex = '1201016955b93c'
const maxPropertyTolerance = 64
const missingKey: KeyLookup = {}
const statisticsSuffix = /\.+\d[\d.]*%$/
const filesPurpose = 'files'
const otherBucket = 64
const paddingBuckets: readonly number[] = [64, 128, 256]
const largestBucketSize = 65_536
const oversizedBucketSize = 2 ** 30
const favoriteBuckets: readonly number[] = [16]
const specTolerance: ToleranceCase = {
  source: VectorSource.TokenEnvelopeSpec,
  overdue: 5,
  clockTolerance: 10,
}
const tamperedName: `${LacreErrorName}` = 'TamperedError'
const tamperedMessage = 'lacre: invalid token'
const bitsPerByte = 8
const base64Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const base64UrlAlphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const paddedFlagFlipped: TokenAlterationCase = {
  label: 'flipping bit 0, the low bit of byte 0',
  source: VectorSource.TokenBytesByHand,
  alter: (token) => flipBit(token, 0),
  hex: '11010105064aa7a3ef465c8fe4aec8ba7fe84cbb8c74',
}
const versionBitFlipped: TokenAlterationCase = {
  label: 'flipping bit 7, the high bit of byte 0',
  source: VectorSource.TokenBytesByHand,
  alter: (token) => flipBit(token, 7),
  hex: '90010105064aa7a3ef465c8fe4aec8ba7fe84cbb8c74',
}
const codecIdForged: TokenAlterationCase = {
  label: 'setting byte 2 to 0x02',
  source: VectorSource.TokenBytesByHand,
  alter: (token) => setByte(token, 2, 0x02),
  hex: '10010205064aa7a3ef465c8fe4aec8ba7fe84cbb8c74',
}
const uint32Written: TokenAlterationCase = {
  label: 'writing 0x01020304 big-endian at byte 3',
  source: VectorSource.TokenBytesByHand,
  alter: (token) => setUint32(token, 3, 0x01020304),
  hex: '10010101020304a3ef465c8fe4aec8ba7fe84cbb8c74',
}
const firstFourBytesKept: TokenAlterationCase = {
  label: 'keeping the first 4 bytes',
  source: VectorSource.TokenBytesByHand,
  alter: (token) => truncateBytes(token, 4),
  hex: '10010105',
}
const noByteKept: TokenAlterationCase = {
  label: 'keeping no byte',
  source: VectorSource.TokenBytesByHand,
  alter: (token) => truncateBytes(token, 0),
  hex: '',
}
const zeroByteAppended: TokenAlterationCase = {
  label: 'appending a zero byte',
  source: VectorSource.TokenBytesByHand,
  alter: appendByte,
  hex: '10010105064aa7a3ef465c8fe4aec8ba7fe84cbb8c7400',
}
const lowestCharacterBit = 0b000001
const lastBitFlipped: TokenAlteration = (token) =>
  flipBit(token, tokenBytes(token).length * bitsPerByte - 1)
const nonCanonicalSpelling: TokenAlteration = (token) => {
  const lastCharacterValue = base64UrlAlphabet.indexOf(token.at(-1) ?? '')
  return token
    .slice(0, -1)
    .concat(base64UrlAlphabet.charAt(lastCharacterValue ^ lowestCharacterBit))
}
const paddingCharacterAppended: TokenAlteration = (token) => token.concat('=')
const lineBreakAppended: TokenAlteration = (token) => token.concat('\n')
const urlSafeCharacter = /[-_]/
const standardAlphabetSpelling: TokenAlteration = (token) =>
  token.replace(urlSafeCharacter, (character) =>
    base64Alphabet.charAt(base64UrlAlphabet.indexOf(character)),
  )
const characterAppended: TokenAlteration = (token) => token.concat('A')
const tokenKept: TokenAlteration = (token) => token
const allZerosPadding: PaddingRejectionCase = {
  label: 'all zeros',
  source: VectorSource.Iso7816PaddingByHand,
  hex: '00000000',
}
const emptyPadding: PaddingRejectionCase = {
  label: 'an empty input',
  source: VectorSource.Iso7816PaddingByHand,
  hex: '',
}
const wrongMarkerPadding: PaddingRejectionCase = {
  label: 'a last non-zero byte 0x01',
  source: VectorSource.Iso7816PaddingByHand,
  hex: '05010000',
}
const codecFailure = new RangeError('cursor out of range')
const resolverFailure = new Error('key service unreachable')
const printableKeyText = 'lacre-master-key-never-printed!!'
const fullInspection: InspectOptions = {
  showHidden: true,
  depth: Number.POSITIVE_INFINITY,
  getters: true,
}
const failingCodec: Codec<Uint8Array> = {
  id: firstApplicationCodecId,
  encode: (value) => value,
  decode: () => {
    throw codecFailure
  },
}
const bytesWithIdSetId: Codec<Uint8Array> = { ...bytes, id: idSetCodecId }
const bytesWithApplicationId: Codec<Uint8Array> = { ...bytes, id: firstApplicationCodecId }
const withSymbolNamedCodec = (enumerable: boolean) => () => {
  const codecs: CodecRecord<SymbolNamedCodecValues> = { ids: idSet }
  return Object.defineProperty(codecs, Symbol('raw'), { value: bytes, enumerable })
}
const notBase64Url: TokenAlteration = () => '!'
const duplicateOnFirstRead = () => {
  const firstReads = [bytesWithIdSetId]
  const codecs: CodecRecord<DuplicateCodecValues> = {
    first: idSet,
    second: bytes,
    get third() {
      return firstReads.shift() ?? bytesWithApplicationId
    },
  }
  return codecs
}
const injectedText = 'injected'
const injectedCodec: Codec<string> = {
  id: bytesCodecId,
  encode: () => new Uint8Array(),
  decode: () => injectedText,
}
const textModeScript = (text: string) => {
  const mode: ModeScript = {
    label: `the text ${JSON.stringify(text)}`,
    script: JSON.stringify(text),
  }
  return mode
}
const countingResolutions = () => {
  let resolutionCount = 0
  const keys: Keyring = {
    activeKeyId: firstKeyId,
    resolve: (keyId) => {
      resolutionCount += 1
      return standardKeyring.resolve(keyId)
    },
  }
  const counter: ResolutionCounter = { keys, resolutions: () => resolutionCount }
  return counter
}
const countingIdReads = () => {
  let readCount = 0
  const codec: Codec<readonly number[]> = {
    ...idSet,
    get id() {
      readCount += 1
      return idSetCodecId
    },
  }
  const counter: IdReadCounter = { codec, reads: () => readCount }
  return counter
}
const genericRejection: RejectionShape = {
  constructor: TamperedError,
  name: tamperedName,
  message: tamperedMessage,
}
const unchanged: AttemptChange = (attempt) => attempt
const altering = (alter: TokenAlteration) => {
  const change: AttemptChange = ({ token, options }) => ({ token: alter(token), options })
  return change
}
const codecFailureTampering: TamperingCase = {
  label: 'issuing it with a codec that throws',
  source: VectorSource.TokenEnvelopeSpec,
  issued: IssuedToken.FailingCodec,
  change: unchanged,
  rejection: { ...genericRejection, cause: codecFailure },
}
const pagePurpose = 'next-page:orders'
const pageCursor: Cursor = { position: 4200, direction: SortDirection.Descending }
const directionAfterLast: SortDirection = SortDirection.Descending + 1
const unknownDirectionPayload: PayloadRejectionCase = {
  label: 'a direction byte of 0x02',
  source: VectorSource.CursorBytesByHand,
  hex: '0000106802',
}
const shortCursorPayload: PayloadRejectionCase = {
  label: 'a payload of 4 bytes',
  source: VectorSource.CursorBytesByHand,
  hex: '00001068',
}
const cursorRejection = (message: string) => {
  const rejection: CodecRejectionShape = {
    ...genericRejection,
    cause: { constructor: RangeError, message },
  }
  return rejection
}
const tamperedBy = ({ label, alter }: TokenAlterationCase) => {
  const tampering: TamperingCase = {
    label,
    source: VectorSource.TokenEnvelopeSpec,
    issued: IssuedToken.Favorites,
    change: altering(alter),
    rejection: genericRejection,
  }
  return tampering
}
const vectorNonce = sequenceBytes(sealNonceLength, 0x00)
const unknownKeyId = 9
const unpublishedKey = sequenceBytes(32, 0x40)
const versionTwoWritten: TokenAlteration = (token) => setByte(token, 0, 0x20)
const firstCiphertextBitFlipped: TokenAlteration = (token) =>
  flipBit(token, (baseHeaderLength + sealNonceLength) * bitsPerByte)
const lastByteCut: TokenAlteration = (token) => truncateBytes(token, tokenBytes(token).length - 1)
const fiftyIds: readonly number[] = Array.from(
  { length: 50 },
  (_entry, index) => (index * 7919 + 13) % 100_000,
).toSorted((left, right) => left - right)
const signIdSetBasic: IdSetVectorCase = {
  name: 'sign-idset-basic',
  mode: Mode.Sign,
  purpose,
  activeKeyId: firstKeyId,
  codec: VectorCodec.IdSet,
  input: favoriteIds,
}
const signIdSetTwoIds: IdSetVectorCase = {
  ...signIdSetBasic,
  name: 'sign-idset-two-ids',
  input: [5, 12],
}
const sealIdSetBasic: IdSetVectorCase = {
  ...signIdSetBasic,
  name: 'seal-idset-basic',
  mode: Mode.Seal,
}
const signBytesEmpty: BytesVectorCase = {
  name: 'sign-bytes-empty',
  mode: Mode.Sign,
  purpose,
  activeKeyId: firstKeyId,
  codec: VectorCodec.Bytes,
  input: '',
}
const signIdSetExpiry: IdSetVectorCase = {
  ...signIdSetBasic,
  name: 'sign-idset-expiry',
  expiresIn: 86_400,
}
const unknownKeyIdSet: IdSetVectorCase = {
  ...signIdSetBasic,
  name: 'unknown-key',
  activeKeyId: unknownKeyId,
  input: [5],
}
const idSetOnly: readonly VectorCodec[] = [VectorCodec.IdSet]
const bytesOnly: readonly VectorCodec[] = [VectorCodec.Bytes]
const expiryRewrittenToBeforeIssue: TokenAlteration = (token) =>
  setUint32(token, baseHeaderLength, issueTime - 1)
const alteredFrom = (from: PositiveVectorCase, alter: TokenAlteration) => {
  const origin: AlteredVectorToken = { kind: VectorTokenOriginKind.Altered, from, alter }
  return origin
}
const issuedFrom = (from: PositiveVectorCase) => alteredFrom(from, tokenKept)
const fromBytes = (hex: string) => {
  const origin: BytesVectorToken = { kind: VectorTokenOriginKind.Bytes, hex }
  return origin
}
const favoritesReference: ReferenceTokenInput = {
  mode: Mode.Sign,
  keyId: firstKeyId,
  codecId: idSetCodecId,
  masterKey: masterKey1,
  purpose,
  payload: new Uint8Array(),
  nonce: vectorNonce,
  padded: true,
}
const referenceOrigin = (input: ReferenceTokenInput) => {
  const origin: ReferenceVectorToken = { kind: VectorTokenOriginKind.Reference, input }
  return origin
}
const paddedFavoritesBody = ({ hex }: PaddingRejectionCase) =>
  referenceOrigin({ ...favoritesReference, payload: fromHex(hex) })

export const FIXTURES = Object.freeze<Fixtures>({
  errors: [
    {
      create: (options) => new TamperedError(options),
      name: tamperedName,
      message: tamperedMessage,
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
    propertyTextUnits: Array.from(base64UrlAlphabet.concat('=+/ .\n\t\r\fé\u0100😀\uD800')),
  },
  hex: {
    invalidTexts: ['abc', 'zz', '05 06', '05 06 4a'],
    maxPropertyBytes,
    invalidBytes: [-1, 256, 1.5, Number.NaN],
    maxByte: 0xff,
  },
  idSet: {
    codecId: { source: VectorSource.PayloadCodecsSpec, id: idSetCodecId },
    knownAnswers: [
      { source: VectorSource.PayloadCodecsSpec, ids: favoriteIds, hex: favoritePayloadHex },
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
    sortedUnique: favoriteIds,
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
    invalidVarintPayloads: [
      {
        label: 'a 9-byte varint ending in 00',
        source: VectorSource.Leb128ByHand,
        hex: '808080808080808000',
      },
      {
        label: 'an 8-byte varint worth 2^53 + 2^49 - 1',
        source: VectorSource.Leb128ByHand,
        hex: 'ffffffffffffff10',
      },
    ],
    invalidVarintMessage: 'lacre: invalid varint',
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
    codecId: { source: VectorSource.PayloadCodecsSpec, id: bytesCodecId },
    knownAnswers: [
      { source: VectorSource.PayloadCodecsSpec, hex: '' },
      { source: VectorSource.PayloadCodecsSpecIdentityRule, hex: '00ff10' },
    ],
    viewCases: [uint8ArrayView, nodeBufferView],
    maxPropertyBytes,
    maxPropertyMarginBytes: 16,
  },
  padding: {
    buckets: paddingBuckets,
    bucketCases: [
      { source: VectorSource.TokenEnvelopeSpec, length: 40, bucket: 64 },
      { source: VectorSource.Iso7816PaddingByHand, length: 0, bucket: 64 },
      { source: VectorSource.Iso7816PaddingByHand, length: 63, bucket: 64 },
      { source: VectorSource.Iso7816PaddingByHand, length: 64, bucket: 128 },
      { source: VectorSource.Iso7816PaddingByHand, length: 127, bucket: 128 },
      { source: VectorSource.Iso7816PaddingByHand, length: 128, bucket: 256 },
      { source: VectorSource.Iso7816PaddingByHand, length: 255, bucket: 256 },
    ],
    knownAnswers: [
      {
        source: VectorSource.Iso7816PaddingByHand,
        payloadHex: '05',
        bucket: 4,
        paddedHex: '05800000',
      },
      { source: VectorSource.Iso7816PaddingByHand, payloadHex: '', bucket: 1, paddedHex: '80' },
      {
        source: VectorSource.Iso7816PaddingByHand,
        payloadHex: '',
        bucket: 4,
        paddedHex: '80000000',
      },
      {
        source: VectorSource.Iso7816PaddingByHand,
        payloadHex: '0102',
        bucket: 3,
        paddedHex: '010280',
      },
      {
        source: VectorSource.Iso7816PaddingByHand,
        payloadHex: '0080',
        bucket: 4,
        paddedHex: '00808000',
      },
      {
        source: VectorSource.Iso7816PaddingByHand,
        payloadHex: '8000',
        bucket: 5,
        paddedHex: '8000800000',
      },
    ],
    overflowCases: [
      { source: VectorSource.Iso7816PaddingByHand, length: 256 },
      { source: VectorSource.Iso7816PaddingByHand, length: 300 },
    ],
    invalidPaddings: [
      allZerosPadding,
      { label: 'a single zero byte', source: VectorSource.Iso7816PaddingByHand, hex: '00' },
      emptyPadding,
      wrongMarkerPadding,
      {
        label: 'a last non-zero byte 0x81',
        source: VectorSource.Iso7816PaddingByHand,
        hex: '0581',
      },
      {
        label: 'a non-zero byte after the marker',
        source: VectorSource.Iso7816PaddingByHand,
        hex: '80080000',
      },
    ],
    normalizationCases: [
      {
        label: 'an unsorted list with a duplicate',
        source: VectorSource.V1CorePlan,
        pad: [256, 64, 128, 64],
        buckets: [64, 128, 256],
      },
      { label: 'a single size', source: VectorSource.TokenEnvelopeSpec, pad: 128, buckets: [128] },
      {
        label: 'a list of one size',
        source: VectorSource.TokenEnvelopeSpec,
        pad: [128],
        buckets: [128],
      },
      {
        label: 'the largest allowed size',
        source: VectorSource.TokenEnvelopeSpec,
        pad: largestBucketSize,
        buckets: [largestBucketSize],
      },
    ],
    invalidBuckets: [
      { label: 'an empty list', source: VectorSource.V1CorePlan, pad: [] },
      { label: 'a zero size', source: VectorSource.V1CorePlan, pad: 0 },
      { label: 'a single fractional size', source: VectorSource.V1CorePlan, pad: 1.5 },
      { label: 'a list with a zero size', source: VectorSource.V1CorePlan, pad: [0] },
      { label: 'a negative size', source: VectorSource.V1CorePlan, pad: [-1] },
      { label: 'a fractional size', source: VectorSource.V1CorePlan, pad: [1.5] },
      { label: 'NaN', source: VectorSource.V1CorePlan, pad: Number.NaN },
      {
        label: 'an infinite size',
        source: VectorSource.V1CorePlan,
        pad: [Number.POSITIVE_INFINITY],
      },
      {
        label: 'a size above 2^53 - 1',
        source: VectorSource.V1CorePlan,
        pad: [Number.MAX_SAFE_INTEGER + 1],
      },
      {
        label: 'one invalid size among valid ones',
        source: VectorSource.V1CorePlan,
        pad: [64, 0, 128],
      },
      {
        label: 'a single size one byte above the largest allowed size',
        source: VectorSource.TokenEnvelopeSpec,
        pad: largestBucketSize + 1,
      },
      {
        label: 'a list with a size one byte above the largest allowed size',
        source: VectorSource.TokenEnvelopeSpec,
        pad: [64, largestBucketSize + 1],
      },
      {
        label: 'a size of 2^30 bytes',
        source: VectorSource.TokenEnvelopeSpec,
        pad: oversizedBucketSize,
      },
    ],
    invalidBucketSizes: [
      0,
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
      largestBucketSize + 1,
      oversizedBucketSize,
    ],
    largestBucketSize,
    firstSizeBeyondInt32: 2 ** 31,
    reference: {
      marker: 0x80,
      markerHex: '80',
      zeroHex: '00',
      paddedHex: /^((?:[0-9a-f]{2})*?)80(?:00)*$/,
      maxByte: 0xff,
      markerLength: 1,
    },
    maxPropertyBuckets: 6,
    maxPropertyBucketBytes: 300,
    duplicateProneBucketMax: 8,
    maxPropertyOverflowBytes: 8,
    maxPropertyPaddedBytes: 16,
    maxPropertyZeroBytes: 8,
    statisticsSuffix,
    propertyRuns: 100,
  },
  format: {
    knownAnswers: [
      {
        label: 'a sign header without flags',
        source: VectorSource.TokenEnvelopeSpec,
        header: { mode: Mode.Sign, keyId: 2, codecId: 1, padded: false },
        length: 3,
        hex: '100201',
      },
      {
        label: 'the header of the sign known-answer token',
        source: VectorSource.V1CorePlan,
        header: { mode: Mode.Sign, keyId: 1, codecId: 1, padded: false },
        length: 3,
        hex: '100101',
      },
      {
        label: 'the header of the seal known-answer token',
        source: VectorSource.V1CorePlan,
        header: { mode: Mode.Seal, keyId: 1, codecId: 1, padded: false },
        length: 3,
        hex: '140101',
      },
      {
        label: 'a seal header expiring at the fixed test time',
        source: VectorSource.HeaderBitsByHand,
        header: { mode: Mode.Seal, keyId: 1, codecId: 1, padded: false, expiresAt: 1_767_225_600 },
        length: 7,
        hex: '1601016955b900',
      },
      {
        label: 'a padded seal header with expiry',
        source: VectorSource.V1CorePlan,
        header: { mode: Mode.Seal, keyId: 9, codecId: 0x80, padded: true, expiresAt: 0x01020304 },
        length: 7,
        hex: '17098001020304',
      },
      {
        label: 'a padded sign header with the largest key and codec ids',
        source: VectorSource.HeaderBitsByHand,
        header: { mode: Mode.Sign, keyId: 255, codecId: 255, padded: true },
        length: 3,
        hex: '11ffff',
      },
      {
        label: 'a sign header expiring at second 0',
        source: VectorSource.HeaderBitsByHand,
        header: { mode: Mode.Sign, keyId: 0, codecId: 2, padded: false, expiresAt: 0 },
        length: 7,
        hex: '12000200000000',
      },
      {
        label: 'a padded sign header expiring at 2^32 - 1',
        source: VectorSource.HeaderBitsByHand,
        header: { mode: Mode.Sign, keyId: 128, codecId: 0x7f, padded: true, expiresAt: 0xffffffff },
        length: 7,
        hex: '13807fffffffff',
      },
      {
        label: 'a padded seal header expiring at 2^31',
        source: VectorSource.HeaderBitsByHand,
        header: { mode: Mode.Seal, keyId: 0, codecId: 0, padded: true, expiresAt: 0x80000000 },
        length: 7,
        hex: '17000080000000',
      },
    ],
    versionRejections: [
      {
        label: 'version 2',
        source: VectorSource.V1CorePlan,
        headerHex: '200201',
        bodyLength: 16,
        mode: Mode.Sign,
      },
      {
        label: 'version 0',
        source: VectorSource.HeaderBitsByHand,
        headerHex: '000201',
        bodyLength: 16,
        mode: Mode.Sign,
      },
      {
        label: 'version 15',
        source: VectorSource.HeaderBitsByHand,
        headerHex: 'f00201',
        bodyLength: 16,
        mode: Mode.Sign,
      },
      {
        label: 'version 2 with seal mode bits where sign is expected',
        source: VectorSource.TokenEnvelopeSpec,
        headerHex: '240201',
        bodyLength: 28,
        mode: Mode.Sign,
      },
      {
        label: 'version 2 with reserved mode 3 where seal is expected',
        source: VectorSource.TokenEnvelopeSpec,
        headerHex: '2c0201',
        bodyLength: 28,
        mode: Mode.Seal,
      },
      {
        label: 'a lone version 2 byte',
        source: VectorSource.TokenEnvelopeSpec,
        headerHex: '20',
        bodyLength: 0,
        mode: Mode.Sign,
      },
      {
        label: 'version 0 with seal mode bits, both flags and no body',
        source: VectorSource.HeaderBitsByHand,
        headerHex: '070201',
        bodyLength: 0,
        mode: Mode.Seal,
      },
    ],
    headerRejections: [
      {
        label: 'an empty token where sign is expected',
        source: VectorSource.V1CorePlan,
        headerHex: '',
        bodyLength: 0,
        mode: Mode.Sign,
      },
      {
        label: 'an empty token where seal is expected',
        source: VectorSource.V1CorePlan,
        headerHex: '',
        bodyLength: 0,
        mode: Mode.Seal,
      },
      {
        label: 'a seal header where sign is expected',
        source: VectorSource.TokenEnvelopeSpec,
        headerHex: '140201',
        bodyLength: 28,
        mode: Mode.Sign,
      },
      {
        label: 'a sign header where seal is expected',
        source: VectorSource.TokenEnvelopeSpec,
        headerHex: '100201',
        bodyLength: 28,
        mode: Mode.Seal,
      },
      {
        label: 'reserved mode 2 where sign is expected',
        source: VectorSource.TokenEnvelopeSpec,
        headerHex: '180201',
        bodyLength: 28,
        mode: Mode.Sign,
      },
      {
        label: 'reserved mode 3 where sign is expected',
        source: VectorSource.TokenEnvelopeSpec,
        headerHex: '1c0201',
        bodyLength: 28,
        mode: Mode.Sign,
      },
      {
        label: 'reserved mode 2 where seal is expected',
        source: VectorSource.TokenEnvelopeSpec,
        headerHex: '180201',
        bodyLength: 28,
        mode: Mode.Seal,
      },
      {
        label: 'reserved mode 3 where seal is expected',
        source: VectorSource.TokenEnvelopeSpec,
        headerHex: '1c0201',
        bodyLength: 28,
        mode: Mode.Seal,
      },
      {
        label: 'a lone sign header byte',
        source: VectorSource.HeaderBitsByHand,
        headerHex: '10',
        bodyLength: 0,
        mode: Mode.Sign,
      },
      {
        label: 'a sign token one byte short of its tag',
        source: VectorSource.V1CorePlan,
        headerHex: '100201',
        bodyLength: 15,
        mode: Mode.Sign,
      },
      {
        label: 'a seal token one byte short of nonce and tag',
        source: VectorSource.V1CorePlan,
        headerHex: '140201',
        bodyLength: 27,
        mode: Mode.Seal,
      },
      {
        label: 'an expiry flag without expiry bytes',
        source: VectorSource.V1CorePlan,
        headerHex: '120201',
        bodyLength: 3,
        mode: Mode.Sign,
      },
      {
        label: 'a sign token with the expires flag and only the length of one without it',
        source: VectorSource.HeaderBitsByHand,
        headerHex: '120201',
        bodyLength: 16,
        mode: Mode.Sign,
      },
      {
        label: 'a seal token with the expires flag and only the length of one without it',
        source: VectorSource.HeaderBitsByHand,
        headerHex: '160201',
        bodyLength: 28,
        mode: Mode.Seal,
      },
      {
        label: 'a sign token with expiry one byte short of its tag',
        source: VectorSource.HeaderBitsByHand,
        headerHex: '12020100000000',
        bodyLength: 15,
        mode: Mode.Sign,
      },
      {
        label: 'a seal token with expiry one byte short of nonce and tag',
        source: VectorSource.HeaderBitsByHand,
        headerHex: '16020100000000',
        bodyLength: 27,
        mode: Mode.Seal,
      },
    ],
    concatKnownAnswers: [
      { source: VectorSource.V1CorePlan, partsHex: ['01', '', '0203'], hex: '010203' },
    ],
    keyIdBoundaries: [0, 255],
    codecIdBoundaries: [0x00, 0x01, 0x02, 0x03, 0x7f, 0x80, 0xff],
    expiryBoundaries: [0, 0x7fffffff, 0x80000000, 0xffffffff],
    otherVersionBoundaries: [0, 2, 15],
    everyFirstByte: Array.from({ length: 256 }, (_entry, byte) => byte),
    longTokenLength: 35,
    reference: {
      version: 1,
      maxVersion: 15,
      maxModeBits: 3,
      versionWeight: 16,
      modeWeight: 4,
      expiresWeight: 2,
      paddedWeight: 1,
      wireModes,
      nonceLengths: { [Mode.Sign]: 0, [Mode.Seal]: sealNonceLength },
      tagLength,
      baseHeaderLength,
      expiryLength: 4,
      maxByte: 0xff,
      maxExpiry,
      radix: 16,
      byteHexWidth: 2,
      expiryHexWidth: 8,
      versionRejection: 'VersionError',
      tamperedRejection: tamperedName,
    },
    maxPropertyExtraBytes: 8,
    maxPropertyMarginBytes: 4,
    maxPropertyParts: 6,
    maxPropertyPartBytes: 16,
    nonEmptyTokenWeight: 9,
    emptyTokenWeight: 1,
  },
  purpose,
  causeField: 'cause',
  context: { drawNonce: () => vectorNonce, now: issueTime },
  vectorNonce,
  keys: { masterKey1, masterKey2 },
  subkeys: [
    { source: VectorSource.V1CorePlan, mode: Mode.Sign, subkeyHex: signSubkeyHex },
    { source: VectorSource.V1CorePlan, mode: Mode.Seal, subkeyHex: sealSubkeyHex },
  ],
  crypto: {
    hkdfKnownAnswers: [
      {
        source: VectorSource.Rfc5869TestCase3,
        ikmHex: '0b'.repeat(22),
        infoHex: '',
        okmHex: '8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d',
      },
    ],
    subkeyInfos: [
      {
        source: VectorSource.HkdfInfoByHand,
        mode: Mode.Sign,
        infoHex: '6c616372652d763100006661766f7269746573',
      },
      {
        source: VectorSource.V1CorePlan,
        mode: Mode.Seal,
        infoHex: '6c616372652d763100016661766f7269746573',
      },
    ],
    hmacKnownAnswers: [
      {
        label: 'key "Jefe" and data "what do ya want for nothing?"',
        source: VectorSource.Rfc4231TestCase2,
        keyHex: '4a656665',
        dataHex: '7768617420646f2079612077616e7420666f72206e6f7468696e673f',
        tagHex: '5bdcc146bf60754e6a042426089575c7',
      },
      {
        label: 'the sign known-answer header and payload under the sign subkey',
        source: VectorSource.V1CorePlan,
        keyHex: signSubkeyHex,
        dataHex: '10010105064a',
        tagHex: 'a7a3ef465c8fe4aec8ba7fe84cbb8c74',
      },
    ],
    gcmKnownAnswers: [
      {
        label: 'the seal known-answer payload under the seal subkey',
        source: VectorSource.V1CorePlan,
        keyHex: sealSubkeyHex,
        nonceHex: '000102030405060708090a0b',
        plaintextHex: favoritePayloadHex,
        additionalDataHex: '140101',
        sealedHex: 'f0c722b90a34e63a267e75d0d52e68b0f84081',
      },
      {
        label: 'the 60-byte AES-256 plaintext with 20 bytes of additional data',
        source: VectorSource.GcmSpecTestCase16,
        keyHex: 'feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308',
        nonceHex: 'cafebabefacedbaddecaf888',
        plaintextHex:
          'd9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39',
        additionalDataHex: 'feedfacedeadbeeffeedfacedeadbeefabaddad2',
        sealedHex:
          '522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f66276fc6ece0f4e1768cddf8853bb2d551b',
      },
    ],
    equalityCases: [
      {
        label: 'two equal arrays',
        source: VectorSource.ByteEqualityByHand,
        leftHex: '0102',
        rightHex: '0102',
        equal: true,
      },
      {
        label: 'two empty arrays',
        source: VectorSource.ByteEqualityByHand,
        leftHex: '',
        rightHex: '',
        equal: true,
      },
      {
        label: 'arrays that differ in the last byte',
        source: VectorSource.ByteEqualityByHand,
        leftHex: '0102',
        rightHex: '0103',
        equal: false,
      },
      {
        label: 'arrays that differ in the first byte',
        source: VectorSource.ByteEqualityByHand,
        leftHex: '0102',
        rightHex: '8102',
        equal: false,
      },
      {
        label: 'an array and its prefix',
        source: VectorSource.ByteEqualityByHand,
        leftHex: '0102',
        rightHex: '01',
        equal: false,
      },
      {
        label: 'a prefix and the longer array',
        source: VectorSource.ByteEqualityByHand,
        leftHex: '01',
        rightHex: '0102',
        equal: false,
      },
      {
        label: 'an empty array and a zero byte',
        source: VectorSource.ByteEqualityByHand,
        leftHex: '',
        rightHex: '00',
        equal: false,
      },
    ],
    purposeBoundaries: [
      'a',
      '\u007f',
      'ñ',
      '😀',
      maxTwoBytePurpose,
      '€'.repeat(85),
      '😀'.repeat(63).concat('abc'),
      'a'.repeat(255),
    ],
    viewCases: [uint8ArrayView, nodeBufferView, sharedArrayBufferView],
    headerLengths: [3, 7],
    subkeyProbe: { data: sequenceBytes(16, 0x40), nonce: sequenceBytes(12, 0x60) },
    subkeyUseCases: [
      {
        source: VectorSource.V1PublicationDesign,
        mode: Mode.Sign,
      },
      {
        source: VectorSource.V1PublicationDesign,
        mode: Mode.Seal,
      },
    ],
    nonceDraws: 64,
    reference: {
      infoLabel: 'lacre-v1',
      infoSeparator: 0x00,
      wireModes,
      hash: 'sha256',
      cipher: 'aes-256-gcm',
      textEncoding: 'utf8',
      keyLength: 32,
      subkeyLength: 32,
      nonceLength: sealNonceLength,
      tagLength,
      minPurposeBytes: 1,
      maxPurposeBytes: 255,
      maxPurposeCodePoints: 63,
      purposeFiller: 'a',
      bitsPerByte,
      maxByte: 0xff,
      webCryptoKeys: {
        [Mode.Sign]: { algorithm: { name: 'HMAC', hash: 'SHA-256' }, usages: ['sign'] },
        [Mode.Seal]: { algorithm: { name: 'AES-GCM' }, usages: ['decrypt', 'encrypt'] },
      },
      rawKeyFormat: 'raw',
    },
    maxPropertyDataBytes: maxPropertyBytes,
    maxPropertyAdditionalDataBytes: 16,
    maxPropertyMarginBytes: 8,
    maxPropertyExtraBytes: 4,
    emptyDataWeight: 1,
    nonEmptyDataWeight: 3,
  },
  keyring: {
    standard: standardKeyring,
    rotated: rotatedKeyring,
    revoked: revokedKeyring,
    keyless: { activeKeyId: 1, resolve: () => Promise.resolve(missingKey) },
    rotatedActiveKeyId,
    rotatedResolutions: [
      {
        label: 'retired key 1',
        source: VectorSource.KeyManagementSpec,
        keyId: 1,
        key: masterKey1,
      },
      { label: 'active key 2', source: VectorSource.KeyManagementSpec, keyId: 2, key: masterKey2 },
    ],
    unlistedKeyId: 3,
    revokedKeyId: firstKeyId,
    validConfigs: [
      {
        label: 'the lowest key id as the active key',
        source: VectorSource.KeyManagementSpec,
        config: { active: 0, keys: { 0: masterKey1 } },
      },
      {
        label: 'the highest key id as the active key',
        source: VectorSource.KeyManagementSpec,
        config: { active: 255, keys: { 255: masterKey1 } },
      },
      {
        label: 'key ids 0 and 255 together',
        source: VectorSource.KeyManagementSpec,
        config: { active: 0, keys: { 0: masterKey1, 255: masterKey2 } },
      },
    ],
    invalidConfigs: [
      {
        label: 'an active key that is not listed',
        source: VectorSource.V1CorePlan,
        config: { active: 3, keys: { 1: masterKey1 } },
      },
      {
        label: 'an empty key map',
        source: VectorSource.V1CorePlan,
        config: { active: 1, keys: {} },
      },
      {
        label: 'an active key id above 255',
        source: VectorSource.KeyManagementSpec,
        config: { active: 256, keys: { 256: masterKey1 } },
      },
      {
        label: 'a negative key id',
        source: VectorSource.KeyManagementSpec,
        config: { active: -1, keys: { [-1]: masterKey1 } },
      },
      {
        label: 'a fractional key id',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1.5, keys: { 1.5: masterKey1 } },
      },
      {
        label: 'a NaN key id',
        source: VectorSource.KeyManagementSpec,
        config: { active: Number.NaN, keys: { [Number.NaN]: masterKey1 } },
      },
      {
        label: 'a retired key id above 255',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: { 1: masterKey1, 256: masterKey2 } },
      },
      {
        label: 'a retired negative key id',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: { 1: masterKey1, [-1]: masterKey2 } },
      },
      {
        label: 'a key shorter than 32 bytes',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: { 1: new Uint8Array(31) } },
      },
      {
        label: 'a key longer than 32 bytes',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: { 1: new Uint8Array(33) } },
      },
      {
        label: 'an empty key',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: { 1: new Uint8Array() } },
      },
      {
        label: 'a retired key shorter than 32 bytes',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: { 1: masterKey1, 2: new Uint8Array(31) } },
      },
      {
        label: 'colliding key id texts "1" and "01"',
        source: VectorSource.KeyManagementSpec,
        config: {
          active: 1,
          keys: Object.fromEntries([
            ['1', masterKey1],
            ['01', masterKey2],
          ]),
        },
      },
      {
        label: 'an empty key id text',
        source: VectorSource.KeyManagementSpec,
        config: { active: 0, keys: Object.fromEntries([['', masterKey1]]) },
      },
      {
        label: 'a key id text with a leading space',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: Object.fromEntries([[' 1', masterKey1]]) },
      },
      {
        label: 'a key id text with a leading zero',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: Object.fromEntries([['01', masterKey1]]) },
      },
      {
        label: 'a key id text with a plus sign',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: Object.fromEntries([['+1', masterKey1]]) },
      },
      {
        label: 'a key id text in exponent form',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: Object.fromEntries([['1e0', masterKey1]]) },
      },
      {
        label: 'a hexadecimal key id text',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: Object.fromEntries([['0x1', masterKey1]]) },
      },
      {
        label: 'a key id text with a fraction of zero',
        source: VectorSource.KeyManagementSpec,
        config: { active: 1, keys: Object.fromEntries([['1.0', masterKey1]]) },
      },
      {
        label: 'a negative zero key id text',
        source: VectorSource.KeyManagementSpec,
        config: { active: 0, keys: Object.fromEntries([['-0', masterKey1]]) },
      },
    ],
    invalidKeyLengths: [0, 16, 31, 33],
    viewCases: [uint8ArrayView, nodeBufferView, sharedArrayBufferView],
    keyIdBoundaries: [
      0,
      255,
      -1,
      256,
      1.5,
      254.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      2 ** 32,
    ],
    invalidActiveKeyIds: [256, -1, 1.5, Number.NaN],
    keyLengthBoundaries: [0, 31, 32, 33],
    nonCanonicalKeyIdTexts: ['', '01', ' 1', '1 ', '+1', '1e0', '0x1', '1.0', '-0'],
    passphrase: 'correct horse battery staple 123',
    marginByte: 0xff,
    reference: { keyLength: 32, keyIdMask: 0xff, keyIdCount: 256 },
    maxPropertyKeyId: 512,
    maxPropertyKeyLength: 64,
    maxPropertyKeys: 8,
    maxPropertyMarginBytes: 8,
    resolverFailure,
    disclosure: {
      keyText: printableKeyText,
      key: new TextEncoder().encode(printableKeyText),
      activeKeyId: firstKeyId,
      json: '{"activeKeyId":1}',
      textEncoding: 'base64url',
      whitespace: /\s/g,
      renderings: [
        {
          label: 'JSON.stringify of an enclosing object',
          render: (keys) => JSON.stringify({ keys }),
        },
        { label: 'String conversion', render: String },
        {
          label: 'util.inspect at its most revealing',
          render: (keys) => inspect(keys, fullInspection),
        },
        { label: 'util.format with the o specifier', render: (keys) => format('%o', keys) },
        { label: 'util.format with the O specifier', render: (keys) => format('%O', keys) },
        { label: 'util.format with the j specifier', render: (keys) => format('%j', keys) },
      ],
    },
  },
  envelope: {
    nonceDrawCases: [
      { source: VectorSource.V1PublicationDesign, mode: Mode.Sign, drawnLengths: [] },
      {
        source: VectorSource.V1PublicationDesign,
        mode: Mode.Seal,
        drawnLengths: [sealNonceLength],
      },
    ],
    ids: favoriteIds,
    unsortedIds: [87, 5, 12, 87],
    payloadHex: favoritePayloadHex,
    otherPurpose,
    maxPurpose: maxTwoBytePurpose,
    surrogatePairPurpose: 'favorites \u{1F600}',
    favorites: { codec: idSet, mode: Mode.Sign, keys: standardKeyring, purpose },
    favoritesDecoding: {
      codecs: { favorites: idSet },
      mode: Mode.Sign,
      keys: standardKeyring,
      purpose,
    },
    favoritesEntry: { codec: 'favorites', value: favoriteIds, keyId: 1 },
    knownTokens: [
      { source: VectorSource.V1CorePlan, mode: Mode.Sign, token: signTokenText },
      {
        source: VectorSource.V1CorePlan,
        mode: Mode.Seal,
        token: 'FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ',
      },
    ],
    overheads: [
      { source: VectorSource.TokenEnvelopeSpec, mode: Mode.Sign, overhead: 19 },
      { source: VectorSource.TokenEnvelopeSpec, mode: Mode.Seal, overhead: 31 },
    ],
    invalidPurposes: [
      { label: 'an empty purpose', source: VectorSource.TokenEnvelopeSpec, purpose: '' },
      {
        label: 'a purpose of 128 two-byte characters',
        source: VectorSource.V1CorePlan,
        purpose: 'ñ'.repeat(128),
      },
      {
        label: 'a purpose of 256 one-byte characters',
        source: VectorSource.TokenEnvelopeSpec,
        purpose: 'a'.repeat(256),
      },
      {
        label: 'a lone high surrogate',
        source: VectorSource.Ecma262WellFormedUnicode,
        purpose: '\uD800',
      },
      {
        label: 'a lone low surrogate',
        source: VectorSource.Ecma262WellFormedUnicode,
        purpose: '\uDC00favorites',
      },
      {
        label: 'a reversed surrogate pair',
        source: VectorSource.Ecma262WellFormedUnicode,
        purpose: '\uDE00\uD83D',
      },
    ],
    modeMismatches: [
      { source: VectorSource.TokenEnvelopeSpec, issued: Mode.Sign, expected: Mode.Seal },
      { source: VectorSource.TokenEnvelopeSpec, issued: Mode.Seal, expected: Mode.Sign },
    ],
    validCodecIdBoundaries: [0x01, 0x02, 0x7f, 0x80, 0xff],
    invalidCodecIds: [
      0,
      256,
      257,
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ],
    nonByteOutputs: [
      {
        label: 'a typed array moved onto the array prototype',
        disguise: (payload) => {
          Object.setPrototypeOf(payload, Array.prototype)
          return payload
        },
      },
      {
        label: 'a typed array with no prototype',
        disguise: (payload) => {
          Object.setPrototypeOf(payload, null)
          return payload
        },
      },
      {
        label: 'a proxy that only claims the Uint8Array tag',
        disguise: (payload) =>
          new Proxy(payload, { get: (_target, key) => claimedByteTag.get(key) }),
      },
    ],
    outputMargin: sequenceBytes(4, 0xf0),
    foreignPayloadScript: `Uint8Array.of(${Array.from(fromHex(favoritePayloadHex)).join(', ')})`,
    encodeInputChanges: [
      {
        label: 'the ids',
        change: ({ ids }) => {
          ids.pop()
        },
      },
      {
        label: 'the mode',
        change: ({ options }) => {
          options.mode = otherModes[options.mode]
        },
      },
      {
        label: 'the purpose',
        change: ({ options }) => {
          options.purpose = otherPurpose
        },
      },
      {
        label: 'the keyring',
        change: ({ options }) => {
          options.keys = rotatedKeyring
        },
      },
      {
        label: 'the active key id',
        change: ({ keys }) => {
          keys.activeKeyId = rotatedActiveKeyId
        },
      },
      {
        label: 'the codec',
        change: ({ options }) => {
          options.codec = emptyApplicationCodec
        },
      },
      {
        label: 'the lifetime',
        change: ({ options }) => {
          options.expiresIn = lifetime
        },
      },
    ],
    decodeInputChanges: [
      {
        label: 'the mode',
        change: ({ options }) => {
          options.mode = otherModes[options.mode]
        },
      },
      {
        label: 'the purpose',
        change: ({ options }) => {
          options.purpose = otherPurpose
        },
      },
      {
        label: 'the keyring',
        change: ({ options }) => {
          options.keys = revokedKeyring
        },
      },
      {
        label: 'the allowed codecs',
        change: ({ options }) => {
          options.codecs = { favorites: emptyApplicationCodec }
        },
      },
      {
        label: 'an allowed codec',
        change: ({ codecs }) => {
          codecs.favorites = emptyApplicationCodec
        },
      },
      {
        label: 'the clock tolerance',
        change: ({ options }) => {
          options.clockTolerance = -1
        },
      },
    ],
    reference: {
      tokenEncoding: 'base64url',
      reservedCodecId: 0x00,
      firstSurrogate: 0xd800,
      firstLowSurrogate: 0xdc00,
      lastSurrogate: 0xdfff,
    },
    maxPropertyPayloadBytes: 64,
    maxPropertyCodecId: 512,
    maxPropertyPurposeCodePoints: 128,
    maxPropertyPurposeFill: 300,
    statisticsSuffix,
    propertyRuns: 100,
    invalidModes: {
      source: VectorSource.V1CorePlan,
      rejection: { constructor: TypeError, message: 'lacre: mode must be sign or seal' },
      modes: [
        ...['constructor', '__proto__', 'toString', 'Sign', '', 'SIGN'].map(textModeScript),
        { label: `a String object of "${Mode.Sign}"`, script: `new String('${Mode.Sign}')` },
        {
          label: `an object whose toString alternates "${Mode.Sign}" and "${Mode.Seal}"`,
          script: `{ calls: 0, toString() { this.calls += 1; return this.calls % 2 ? '${Mode.Sign}' : '${Mode.Seal}' } }`,
        },
      ],
      validModes: {
        [Mode.Sign]: textModeScript(Mode.Sign),
        [Mode.Seal]: textModeScript(Mode.Seal),
      },
      invalidPurpose: '',
      resolutionCounter: countingResolutions,
      resolutionsBeforeRejection: 0,
    },
  },
  tokens: {
    source: VectorSource.V1CorePlan,
    tokenText: signTokenText,
    tokenHex: '10010105064aa7a3ef465c8fe4aec8ba7fe84cbb8c74',
    alterations: [
      paddedFlagFlipped,
      versionBitFlipped,
      {
        label: 'flipping bit 8, the low bit of byte 1',
        source: VectorSource.TokenBytesByHand,
        alter: (token) => flipBit(token, 8),
        hex: '10000105064aa7a3ef465c8fe4aec8ba7fe84cbb8c74',
      },
      {
        label: 'flipping bit 175, the high bit of the last byte',
        source: VectorSource.TokenBytesByHand,
        alter: (token) => flipBit(token, 175),
        hex: '10010105064aa7a3ef465c8fe4aec8ba7fe84cbb8cf4',
      },
      codecIdForged,
      {
        label: 'setting the last byte to 0xff',
        source: VectorSource.TokenBytesByHand,
        alter: (token) => setByte(token, 21, 0xff),
        hex: '10010105064aa7a3ef465c8fe4aec8ba7fe84cbb8cff',
      },
      uint32Written,
      firstFourBytesKept,
      noByteKept,
      zeroByteAppended,
    ],
    otherCodecs: { files: bytes },
    verdictAlterations: [
      { alteration: { kind: AlterationKind.CutToLength, at: 22 }, token: signTokenText },
      {
        alteration: { kind: AlterationKind.BitFlipped, at: 0 },
        token: 'EQEBBQZKp6PvRlyP5K7Iun_oTLuMdA',
      },
    ],
    verdicts: [
      {
        alteration: { kind: AlterationKind.CutToLength, at: 22 },
        outcome: AlterationOutcome.Accepted,
      },
      {
        alteration: { kind: AlterationKind.BitFlipped, at: 0 },
        outcome: AlterationOutcome.Rejected,
      },
    ],
    shortToken: 'EAE',
    shortTokenLengthChanges: [
      { alteration: { kind: AlterationKind.CutToLength, at: 0 }, token: '' },
      { alteration: { kind: AlterationKind.CutToLength, at: 1 }, token: 'EA' },
      { alteration: { kind: AlterationKind.ByteAppended, at: 2 }, token: 'EAEA' },
    ],
    shortTokenRejections: [
      {
        alteration: { kind: AlterationKind.CutToLength, at: 0 },
        outcome: AlterationOutcome.Rejected,
      },
      {
        alteration: { kind: AlterationKind.CutToLength, at: 1 },
        outcome: AlterationOutcome.Rejected,
      },
      {
        alteration: { kind: AlterationKind.ByteAppended, at: 2 },
        outcome: AlterationOutcome.Rejected,
      },
    ],
    unreachableKeys: { activeKeyId: firstKeyId, resolve: () => Promise.reject(resolverFailure) },
    reference: { textEncoding: 'base64url', hexEncoding: 'hex' },
  },
  expiry: {
    lifetime,
    expiredAfter: 61,
    farFuture: Number.MAX_SAFE_INTEGER,
    expiring: {
      codec: idSet,
      mode: Mode.Sign,
      keys: standardKeyring,
      purpose,
      expiresIn: lifetime,
    },
    expiringDecode: {
      source: VectorSource.UnixTimeByHand,
      entry: {
        codec: 'favorites',
        value: favoriteIds,
        keyId: 1,
        expiresAt: new Date('2026-01-01T00:01:00Z'),
      },
    },
    expiryField: 'expiresAt',
    headers: [
      {
        source: VectorSource.HeaderBitsByHand,
        mode: Mode.Sign,
        now: issueTime,
        expiresIn: lifetime,
        headerHex: signExpiringHeaderHex,
      },
      {
        source: VectorSource.HeaderBitsByHand,
        mode: Mode.Seal,
        now: issueTime,
        expiresIn: lifetime,
        headerHex: '1601016955b93c',
      },
      {
        source: VectorSource.HeaderBitsByHand,
        mode: Mode.Sign,
        now: issueTime,
        expiresIn: 1,
        headerHex: '1201016955b901',
      },
      {
        source: VectorSource.HeaderBitsByHand,
        mode: Mode.Sign,
        now: issueTime,
        expiresIn: maxExpiry - issueTime,
        headerHex: '120101ffffffff',
      },
      {
        source: VectorSource.HeaderBitsByHand,
        mode: Mode.Seal,
        now: -lifetime,
        expiresIn: lifetime,
        headerHex: '16010100000000',
      },
    ],
    coveredByTolerance: specTolerance,
    acceptedTolerances: [
      specTolerance,
      { source: VectorSource.TokenEnvelopeSpec, overdue: 10, clockTolerance: 10 },
      { source: VectorSource.TokenEnvelopeSpec, overdue: 0, clockTolerance: 0 },
    ],
    rejectedTolerances: [
      { source: VectorSource.V1CorePlan, overdue: 5, clockTolerance: 4 },
      { source: VectorSource.TokenEnvelopeSpec, overdue: 11, clockTolerance: 10 },
      { source: VectorSource.TokenEnvelopeSpec, overdue: 1, clockTolerance: 0 },
    ],
    forgedExpiries: [
      { source: VectorSource.TokenEnvelopeSpec, expiresAt: 1_767_229_200, decodedAfter: 120 },
      { source: VectorSource.TokenEnvelopeSpec, expiresAt: 0, decodedAfter: 0 },
    ],
    invalidLifetimes: [
      0,
      -1,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
      maxExpiry,
      maxExpiry - issueTime + 1,
    ],
    invalidIssueClocks: [
      { source: VectorSource.V1CorePlan, now: -100, expiresIn: 50 },
      { source: VectorSource.V1CorePlan, now: issueTime + 0.5, expiresIn: lifetime },
      { source: VectorSource.V1CorePlan, now: issueTime + 0.5, expiresIn: lifetime - 0.5 },
      { source: VectorSource.V1CorePlan, now: Number.NaN, expiresIn: lifetime },
      { source: VectorSource.V1CorePlan, now: maxExpiry, expiresIn: 1 },
    ],
    invalidTolerances: [
      { source: VectorSource.V1CorePlan, clockTolerance: -1 },
      { source: VectorSource.V1CorePlan, clockTolerance: 1.5 },
      { source: VectorSource.Ecma262SafeIntegers, clockTolerance: Number.NaN },
      { source: VectorSource.Ecma262SafeIntegers, clockTolerance: Number.POSITIVE_INFINITY },
      { source: VectorSource.Ecma262SafeIntegers, clockTolerance: Number.NEGATIVE_INFINITY },
      { source: VectorSource.Ecma262SafeIntegers, clockTolerance: Number.MAX_SAFE_INTEGER + 1 },
    ],
    systemClock: {
      source: VectorSource.UnixTimeByHand,
      lastIssueInstant: new Date('2026-01-01T00:00:00.999Z'),
      headerHex: signExpiringHeaderHex,
      lastValidInstant: new Date('2026-01-01T00:01:00.999Z'),
      firstExpiredInstant: new Date('2026-01-01T00:01:01Z'),
    },
    reference: {
      oneSecond: 1,
      noTolerance: 0,
      statisticsSuffix,
    },
    shortestLifetime: 1,
    toleranceBoundaries: [0, maxPropertyTolerance],
    decodeOffsetBoundaries: [-1, 0, 1],
    maxPropertyTolerance,
    maxPropertyDecodeOffset: 64,
    propertyRuns: 100,
  },
  paddingEnvelope: {
    files: { codec: bytes, mode: Mode.Seal, keys: standardKeyring, purpose: filesPurpose, pad: 16 },
    filesDecoding: {
      codecs: { files: bytes },
      mode: Mode.Seal,
      keys: standardKeyring,
      purpose: filesPurpose,
    },
    sealedFavorites: { codec: idSet, mode: Mode.Seal, keys: standardKeyring, purpose, pad: 128 },
    shortIds: [1],
    longIds: Array.from({ length: 40 }, (_entry, index) => index * 1000),
    favoriteBuckets,
    paddedFavorites: {
      source: VectorSource.Iso7816PaddingByHand,
      hex: '05064a80000000000000000000000000',
    },
    unsortedBuckets: paddingBuckets.toReversed(),
    paddedRoundTrips: [
      { source: VectorSource.V1CorePlan, payloadHex: '' },
      { source: VectorSource.V1CorePlan, payloadHex: '008000' },
    ],
    encodeInputChanges: [
      {
        label: 'the bucket list in place',
        change: ({ buckets }) => {
          buckets.fill(otherBucket)
        },
      },
      {
        label: 'the pad option',
        change: ({ options }) => {
          options.pad = otherBucket
        },
      },
    ],
    statisticsSuffix,
    propertyRuns: 200,
  },
  codecsEnvelope: {
    messageSource: VectorSource.V1CorePlan,
    failingCodec,
    codecFailure,
    invalidPadding: allZerosPadding,
    tamperingDecoding: {
      codecs: { favorites: idSet, files: bytes, failing: failingCodec },
      mode: Mode.Sign,
      keys: standardKeyring,
      purpose,
    },
    respelling: { source: VectorSource.Rfc4648PadBits, respell: nonCanonicalSpelling },
    tamperings: [
      {
        label: 'flipping its last bit, a wrong tag',
        source: VectorSource.TokenEnvelopeSpec,
        issued: IssuedToken.Favorites,
        change: altering(lastBitFlipped),
        rejection: genericRejection,
      },
      tamperedBy(firstFourBytesKept),
      tamperedBy(codecIdForged),
      {
        label: 'setting byte 2 to the reserved id 0x03',
        source: VectorSource.TokenEnvelopeSpec,
        issued: IssuedToken.Favorites,
        change: altering((token) => setByte(token, 2, 0x03)),
        rejection: genericRejection,
      },
      tamperedBy(paddedFlagFlipped),
      tamperedBy(uint32Written),
      tamperedBy(noByteKept),
      tamperedBy(zeroByteAppended),
      {
        label: 'setting one unused trailing bit',
        source: VectorSource.TokenEnvelopeSpec,
        issued: IssuedToken.Favorites,
        change: altering(nonCanonicalSpelling),
        rejection: genericRejection,
      },
      {
        label: 'appending a "=" to its text',
        source: VectorSource.TokenEnvelopeSpec,
        issued: IssuedToken.Favorites,
        change: altering(paddingCharacterAppended),
        rejection: genericRejection,
      },
      {
        label: `decoding for purpose "${otherPurpose}"`,
        source: VectorSource.TokenEnvelopeSpec,
        issued: IssuedToken.Favorites,
        change: ({ token, options }) => ({ token, options: { ...options, purpose: otherPurpose } }),
        rejection: genericRejection,
      },
      {
        label: 'decoding in the other mode',
        source: VectorSource.TokenEnvelopeSpec,
        issued: IssuedToken.Favorites,
        change: ({ token, options }) => ({
          token,
          options: { ...options, mode: otherModes[options.mode] },
        }),
        rejection: genericRejection,
      },
      {
        label: `authenticating a padding of ${allZerosPadding.label}`,
        source: allZerosPadding.source,
        issued: IssuedToken.InvalidPadding,
        change: unchanged,
        rejection: genericRejection,
      },
      codecFailureTampering,
    ],
    codecFailureTampering,
    unknownVersions: [
      {
        label: versionBitFlipped.label,
        source: VectorSource.TokenEnvelopeSpec,
        alter: versionBitFlipped.alter,
      },
      {
        label: 'setting byte 0 to 0x20, version 2',
        source: VectorSource.TokenEnvelopeSpec,
        alter: versionTwoWritten,
      },
      {
        label: 'replacing it with "IA", the byte 0x20',
        source: VectorSource.TokenEnvelopeSpec,
        alter: () => 'IA',
      },
    ],
    duplicateCodecs: [
      {
        label: 'the bytes codec under two names',
        source: VectorSource.PayloadCodecsSpec,
        alter: tokenKept,
        codecs: () => ({ first: idSet, second: bytes, third: bytes }),
      },
      {
        label: 'two codec objects that share id 0x02',
        source: VectorSource.PayloadCodecsSpec,
        alter: tokenKept,
        codecs: () => ({ first: idSet, second: bytes, third: { ...bytes } }),
      },
      {
        label: 'a first and a third codec with id 0x01',
        source: VectorSource.PayloadCodecsSpec,
        alter: tokenKept,
        codecs: () => ({ first: idSet, second: bytes, third: bytesWithIdSetId }),
      },
      {
        label: 'a getter that duplicates id 0x01 once',
        source: VectorSource.V1CorePlan,
        alter: tokenKept,
        codecs: duplicateOnFirstRead,
      },
      {
        label: 'duplicates and a "=" after the token',
        source: VectorSource.V1CorePlan,
        alter: paddingCharacterAppended,
        codecs: () => ({ first: idSet, second: bytes, third: bytes }),
      },
    ],
    symbolNamedCodecs: [
      {
        label: 'the bytes codec under an enumerable symbol key',
        source: VectorSource.PayloadCodecsSpec,
        alter: tokenKept,
        codecs: withSymbolNamedCodec(true),
      },
      {
        label: 'the bytes codec under a non-enumerable symbol key',
        source: VectorSource.PayloadCodecsSpec,
        alter: tokenKept,
        codecs: withSymbolNamedCodec(false),
      },
      {
        label: 'a symbol key and a token that is not base64url',
        source: VectorSource.PayloadCodecsSpec,
        alter: notBase64Url,
        codecs: withSymbolNamedCodec(true),
      },
    ],
    codecNameMessage: 'lacre: codec names must be strings or numbers',
    namedDecoding: {
      codecs: { legacy: bytes, current: idSet },
      mode: Mode.Sign,
      keys: standardKeyring,
      purpose,
    },
    namedEntry: {
      source: VectorSource.PayloadCodecsSpec,
      entry: { codec: 'current', value: favoriteIds, keyId: 1 },
    },
    inheritedProperties: [
      {
        label: 'a codec with the bytes id 0x02',
        source: VectorSource.PayloadCodecsSpec,
        name: 'injected',
        inherited: { value: injectedCodec },
      },
      {
        label: 'a codec with the idSet id 0x01',
        source: VectorSource.PayloadCodecsSpec,
        name: 'shadow',
        inherited: { value: bytesWithIdSetId },
      },
      {
        label: 'null',
        source: VectorSource.PayloadCodecsSpec,
        name: 'flag',
        inherited: { value: null },
      },
      {
        label: 'a codec with the bytes id 0x02 under a symbol key',
        source: VectorSource.PayloadCodecsSpec,
        name: Symbol('inherited'),
        inherited: { value: injectedCodec },
      },
    ],
    idReadCounter: countingIdReads,
    idReads: { source: VectorSource.V1CorePlan, perCall: 1 },
  },
  rotation: {
    retiredEntry: {
      source: VectorSource.KeyManagementSpec,
      entry: { codec: 'favorites', value: favoriteIds, keyId: 1 },
    },
    activeEntry: {
      source: VectorSource.KeyManagementSpec,
      entry: { codec: 'favorites', value: favoriteIds, keyId: rotatedActiveKeyId },
    },
    liveKeys: [
      { keyId: firstKeyId, key: masterKey1 },
      { keyId: rotatedActiveKeyId, key: masterKey2 },
    ],
    resolverFailures: [
      {
        label: 'rejects with',
        source: VectorSource.KeyManagementSpec,
        keys: { activeKeyId: rotatedActiveKeyId, resolve: () => Promise.reject(resolverFailure) },
      },
      {
        label: 'throws',
        source: VectorSource.KeyManagementSpec,
        keys: {
          activeKeyId: rotatedActiveKeyId,
          resolve: () => {
            throw resolverFailure
          },
        },
      },
    ],
    reference: {
      keyIdOffset: 1,
      lowestKeyId: 0,
      highestKeyId: 255,
      singleKey: 1,
      adjacentStep: 1,
    },
    statisticsSuffix,
    propertyRuns: 100,
  },
  tampering: {
    flagCombinations: [
      { label: 'with no flag set', source: VectorSource.TokenEnvelopeSpec, options: {} },
      {
        label: 'with an expiry',
        source: VectorSource.TokenEnvelopeSpec,
        options: { expiresIn: lifetime },
      },
      {
        label: 'with padding',
        source: VectorSource.TokenEnvelopeSpec,
        options: { pad: favoriteBuckets },
      },
      {
        label: 'with an expiry and padding',
        source: VectorSource.TokenEnvelopeSpec,
        options: { expiresIn: lifetime, pad: favoriteBuckets },
      },
    ],
    failureStages: {
      source: VectorSource.TokenEnvelopeSpec,
      outcomes: {
        LacreError: AlterationOutcome.Unexpected,
        TamperedError: AlterationOutcome.Rejected,
        ExpiredError: AlterationOutcome.PassedTag,
        UnknownKeyError: AlterationOutcome.Rejected,
        UnknownCodecError: AlterationOutcome.PassedTag,
        VersionError: AlterationOutcome.Rejected,
        PaddingOverflowError: AlterationOutcome.Unexpected,
      },
    },
  },
  cursor: {
    codecId: { source: VectorSource.PayloadCodecsSpec, id: firstApplicationCodecId },
    value: pageCursor,
    knownAnswer: { source: VectorSource.CursorBytesByHand, hex: '0000106801' },
    roundTrips: [
      pageCursor,
      { position: 0, direction: SortDirection.Ascending },
      { position: 0xffffffff, direction: SortDirection.Descending },
    ],
    invalidCursors: [
      {
        label: 'a negative position',
        source: VectorSource.CursorBytesByHand,
        cursor: { position: -1, direction: SortDirection.Ascending },
      },
      {
        label: 'a fractional position',
        source: VectorSource.CursorBytesByHand,
        cursor: { position: 1.5, direction: SortDirection.Ascending },
      },
      {
        label: 'a position of 2^32',
        source: VectorSource.CursorBytesByHand,
        cursor: { position: 0x100000000, direction: SortDirection.Ascending },
      },
      {
        label: 'a direction after the last one',
        source: VectorSource.CursorBytesByHand,
        cursor: { position: pageCursor.position, direction: directionAfterLast },
      },
    ],
    invalidPayloads: [
      { label: 'no byte', source: VectorSource.CursorBytesByHand, hex: '' },
      shortCursorPayload,
      {
        label: 'a payload of 6 bytes',
        source: VectorSource.CursorBytesByHand,
        hex: '000010680100',
      },
      unknownDirectionPayload,
    ],
    page: { codec: cursorCodec, mode: Mode.Sign, keys: standardKeyring, purpose: pagePurpose },
    pageDecoding: {
      codecs: { cursor: cursorCodec },
      mode: Mode.Sign,
      keys: standardKeyring,
      purpose: pagePurpose,
    },
    pageEntry: {
      source: VectorSource.PayloadCodecsSpec,
      entry: { codec: 'cursor', value: pageCursor, keyId: firstKeyId },
    },
    otherPurpose: purpose,
    otherCodecs: { favorites: idSet },
    malformedPayloads: [
      { ...unknownDirectionPayload, rejection: cursorRejection('invalid cursor direction') },
      { ...shortCursorPayload, rejection: cursorRejection('invalid cursor length') },
    ],
  },
  publicApi: {
    source: VectorSource.V1CorePlan,
    runtimeExports: [
      'ExpiredError',
      'LacreError',
      'LacreErrorName',
      'Mode',
      'PaddingOverflowError',
      'TamperedError',
      'UnknownCodecError',
      'UnknownKeyError',
      'VersionError',
      'bytes',
      'decode',
      'encode',
      'idSet',
      'keyring',
    ],
  },
  vectorCases: {
    publishedKeys: [
      { keyId: firstKeyId, key: masterKey1 },
      { keyId: rotatedActiveKeyId, key: masterKey2 },
    ],
    unpublishedKeys: [{ keyId: unknownKeyId, key: unpublishedKey }],
    positive: [
      signIdSetBasic,
      sealIdSetBasic,
      { ...signIdSetBasic, name: 'sign-idset-empty', input: [] },
      { ...sealIdSetBasic, name: 'seal-idset-max-id', input: [Number.MAX_SAFE_INTEGER] },
      signBytesEmpty,
      { ...signBytesEmpty, name: 'seal-bytes-binary', mode: Mode.Seal, input: '00ff10' },
      signIdSetExpiry,
      {
        ...sealIdSetBasic,
        name: 'seal-idset-padded',
        input: [1, 2, 3, 500, 70_000],
        pad: [16, 32],
      },
      { ...sealIdSetBasic, name: 'seal-idset-expiry-padded', expiresIn: 3_600, pad: [64] },
      { ...signIdSetBasic, name: 'sign-idset-key-2', activeKeyId: rotatedActiveKeyId },
      { ...signIdSetBasic, name: 'sign-idset-utf8-purpose', purpose: 'baja-suscripción' },
      { ...sealIdSetBasic, name: 'seal-idset-fifty', input: fiftyIds },
      {
        ...signIdSetBasic,
        name: 'sign-idset-purpose-as-is-spaces-and-case',
        purpose: ' Favorites ',
      },
      { ...signIdSetBasic, name: 'sign-idset-purpose-as-is-nfd', purpose: 'cafe\u0301' },
    ],
    negative: [
      {
        name: 'tampered-tag-bit',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: alteredFrom(signIdSetBasic, lastBitFlipped),
      },
      {
        name: 'tampered-ciphertext-bit',
        mode: Mode.Seal,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: alteredFrom(sealIdSetBasic, firstCiphertextBitFlipped),
      },
      {
        name: 'truncated-seal',
        mode: Mode.Seal,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: alteredFrom(sealIdSetBasic, lastByteCut),
      },
      {
        name: 'non-canonical-base64',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: alteredFrom(signIdSetBasic, nonCanonicalSpelling),
      },
      {
        name: 'padded-base64',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: alteredFrom(signIdSetBasic, paddingCharacterAppended),
      },
      {
        name: 'empty-token',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: fromBytes(''),
      },
      {
        name: 'wrong-purpose',
        mode: Mode.Sign,
        purpose: otherPurpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: issuedFrom(signIdSetBasic),
      },
      {
        name: 'wrong-mode',
        mode: Mode.Seal,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: issuedFrom(signIdSetBasic),
      },
      {
        name: 'unknown-key',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.UnknownKey,
        origin: issuedFrom(unknownKeyIdSet),
      },
      {
        name: 'unknown-codec',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.UnknownCodec,
        origin: issuedFrom(signBytesEmpty),
      },
      {
        name: 'forged-codec-id',
        mode: Mode.Sign,
        purpose,
        codecs: [VectorCodec.IdSet, VectorCodec.Bytes],
        error: LacreErrorName.Tampered,
        origin: alteredFrom(signIdSetBasic, codecIdForged.alter),
      },
      {
        name: 'unsupported-version',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Version,
        origin: alteredFrom(signIdSetBasic, versionTwoWritten),
      },
      {
        name: 'expired',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Expired,
        now: issueTime + 86_401,
        origin: issuedFrom(signIdSetExpiry),
      },
      {
        name: 'short-unsupported-version',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Version,
        origin: fromBytes('20'),
      },
      {
        name: 'padding-all-zeros',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: paddedFavoritesBody(allZerosPadding),
      },
      {
        name: 'padding-empty',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: paddedFavoritesBody(emptyPadding),
      },
      {
        name: 'padding-wrong-marker',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: paddedFavoritesBody(wrongMarkerPadding),
      },
      {
        name: 'idset-varint-overflow',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: referenceOrigin({
          ...favoritesReference,
          payload: fromHex('80'.repeat(10).concat('01')),
          padded: false,
        }),
      },
      {
        name: 'expired-beyond-tolerance',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        clockTolerance: 10,
        error: LacreErrorName.Expired,
        now: issueTime + 86_411,
        origin: issuedFrom(signIdSetExpiry),
      },
      {
        name: 'unknown-codec-at-expiry-second',
        mode: Mode.Sign,
        purpose,
        codecs: bytesOnly,
        error: LacreErrorName.UnknownCodec,
        now: issueTime + 86_400,
        origin: issuedFrom(signIdSetExpiry),
      },
      {
        name: 'unknown-codec-within-tolerance',
        mode: Mode.Sign,
        purpose,
        codecs: bytesOnly,
        clockTolerance: 10,
        error: LacreErrorName.UnknownCodec,
        now: issueTime + 86_405,
        origin: issuedFrom(signIdSetExpiry),
      },
      {
        name: 'expired-unknown-codec',
        mode: Mode.Sign,
        purpose,
        codecs: bytesOnly,
        error: LacreErrorName.Expired,
        now: issueTime + 86_401,
        origin: issuedFrom(signIdSetExpiry),
      },
      {
        name: 'forged-expiry',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        now: issueTime,
        origin: alteredFrom(signIdSetExpiry, expiryRewrittenToBeforeIssue),
      },
      {
        name: 'padding-wrong-marker-unknown-codec',
        mode: Mode.Sign,
        purpose,
        codecs: bytesOnly,
        error: LacreErrorName.UnknownCodec,
        origin: paddedFavoritesBody(wrongMarkerPadding),
      },
      {
        name: 'idset-varint-non-minimal',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: referenceOrigin({ ...favoritesReference, payload: fromHex('8500'), padded: false }),
      },
      {
        name: 'idset-varint-truncated',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: referenceOrigin({ ...favoritesReference, payload: fromHex('80'), padded: false }),
      },
      {
        name: 'idset-id-overflow',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: referenceOrigin({
          ...favoritesReference,
          payload: fromHex('ffffffffffffff0f00'),
          padded: false,
        }),
      },
      {
        name: 'sign-too-short',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: fromBytes('100101'.concat('00'.repeat(15))),
      },
      {
        name: 'sign-expiry-header-cut',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: fromBytes('12010100'),
      },
      {
        name: 'seal-too-short',
        mode: Mode.Seal,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: fromBytes('140101'.concat('00'.repeat(27))),
      },
      {
        name: 'reserved-mode-two',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: referenceOrigin({ ...favoritesReference, padded: false, firstByte: 0x18 }),
      },
      {
        name: 'reserved-mode-three',
        mode: Mode.Seal,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: referenceOrigin({
          ...favoritesReference,
          mode: Mode.Seal,
          padded: false,
          firstByte: 0x1c,
        }),
      },
      {
        name: 'line-break-base64',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: alteredFrom(signIdSetBasic, lineBreakAppended),
      },
      {
        name: 'standard-alphabet-base64',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: alteredFrom(signIdSetBasic, standardAlphabetSpelling),
      },
      {
        name: 'length-one-mod-four-base64',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: alteredFrom(signIdSetTwoIds, characterAppended),
      },
      {
        name: 'no-allowed-codecs',
        mode: Mode.Sign,
        purpose,
        codecs: [],
        error: LacreErrorName.UnknownCodec,
        origin: issuedFrom(signIdSetBasic),
      },
      {
        name: 'forged-codec-id-not-allowed',
        mode: Mode.Sign,
        purpose,
        codecs: idSetOnly,
        error: LacreErrorName.Tampered,
        origin: alteredFrom(signIdSetBasic, codecIdForged.alter),
      },
    ],
  },
  vectors: {
    codecs: {
      [VectorCodec.IdSet]: { [VectorCodec.IdSet]: idSet },
      [VectorCodec.Bytes]: { [VectorCodec.Bytes]: bytes },
    },
    errors: {
      [LacreErrorName.Tampered]: TamperedError,
      [LacreErrorName.Expired]: ExpiredError,
      [LacreErrorName.UnknownKey]: UnknownKeyError,
      [LacreErrorName.UnknownCodec]: UnknownCodecError,
      [LacreErrorName.Version]: VersionError,
    },
    zeroNonce: new Uint8Array(sealNonceLength),
    millisecondsPerSecond: 1_000,
  },
})
