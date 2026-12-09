import { SortDirection } from '#snippets/codec.js'
import type { Cursor } from '#snippets/codec.js'
import type { CipherGCMTypes } from 'node:crypto'
import type { Arbitrary } from 'fast-check'
import type { decode, encode } from '#lacre/envelope.js'
import type { LacreError, TamperedError } from '#lacre/errors.js'
import type {
  BucketSizes,
  Codec,
  CodecRecord,
  Decoded,
  DecodedEntry,
  DecodedMap,
  DecodeOptions,
  EncodeOptions,
  KeyLookup,
  Keyring,
  KeyringConfig,
  LacreErrorName,
  Mode,
} from '#lacre/index.js'
import type { EncodeContext, Header, ParsedHeader } from '#lacre/lacre.model.js'
import type {
  BytesVector,
  IdSetVector,
  IssuedVector,
  NegativeVector,
  VectorCodec,
  VectorErrorName,
} from '#scripts/vectors.model.js'

export interface ErrorCase {
  readonly create: (options: ErrorOptions) => LacreError
  readonly name: `${LacreErrorName}`
  readonly message: string
}

export enum VectorSource {
  Rfc4648Section5Alphabet = 'RFC 4648 section 5 alphabet',
  Rfc4648Section10 = 'RFC 4648 section 10',
  PayloadCodecsSpec = 'payload-codecs spec',
  Leb128ByHand = 'LEB128 by hand',
  PayloadCodecsSpecIdentityRule = 'identity rule of payload-codecs spec',
  TokenEnvelopeSpec = 'token-envelope spec',
  Iso7816PaddingByHand = 'ISO/IEC 7816-4 padding by hand',
  V1CorePlan = 'v1-core plan',
  HeaderBitsByHand = 'header bits by hand',
  Rfc5869TestCase3 = 'RFC 5869 test case 3',
  Rfc4231TestCase2 = 'RFC 4231 test case 2',
  GcmSpecTestCase16 = 'GCM spec test case 16',
  HkdfInfoByHand = 'HKDF info by hand',
  ByteEqualityByHand = 'byte equality by hand',
  WebCryptoSpec = 'W3C Web Cryptography API',
  KeyManagementSpec = 'key-management spec',
  TokenBytesByHand = 'token bytes by hand',
  UnixTimeByHand = 'Unix time by hand',
  Ecma262SafeIntegers = 'ECMA-262 safe integers',
  Rfc4648PadBits = 'RFC 4648 section 3.5',
  CursorBytesByHand = 'cursor bytes by hand',
  NodeBufferBase64Url = 'node:buffer base64url',
  Ecma262WellFormedUnicode = 'ECMA-262 IsStringWellFormedUnicode',
  V1Vectors = 'spec/vectors/v1.json',
  V1PublicationDesign = 'v1-publication design',
}

export interface Base64UrlKnownAnswer {
  readonly source: VectorSource
  readonly hex: string
  readonly text: string
}

export interface Base64UrlOutcome {
  readonly bytes?: Uint8Array
}

export interface Base64UrlFixtures {
  readonly roundTripLengths: readonly number[]
  readonly largeLength: number
  readonly knownAnswers: readonly Base64UrlKnownAnswer[]
  readonly nonCanonicalTexts: readonly string[]
  readonly urlSafeText: RegExp
  readonly blockLength: number
  readonly invalidLengthRemainder: number
  readonly maxPropertyBytes: number
  readonly maxPropertyTextLength: number
  readonly propertyTextUnits: readonly string[]
}

export interface HexFixtures {
  readonly invalidTexts: readonly string[]
  readonly maxPropertyBytes: number
  readonly invalidBytes: readonly number[]
  readonly maxByte: number
}

export interface IdSetKnownAnswer {
  readonly source: VectorSource
  readonly ids: readonly number[]
  readonly hex: string
}

export interface PayloadRejectionCase {
  readonly label: string
  readonly source: VectorSource
  readonly hex: string
}

export interface SparseIdsCase {
  readonly label: string
  readonly ids: readonly number[]
}

export interface IdSetOutcome {
  readonly ids?: readonly number[]
}

export interface Leb128Reference {
  readonly varintHex: RegExp
  readonly continuationByte: number
  readonly payloadMask: number
  readonly base: bigint
  readonly maxBytes: number
  readonly nonMinimalEnding: number
  readonly maxId: bigint
}

export interface IdSetFixtures {
  readonly codecId: CodecIdKnownAnswer
  readonly knownAnswers: readonly IdSetKnownAnswer[]
  readonly unsorted: readonly number[]
  readonly sortedUnique: readonly number[]
  readonly maxSafeId: number
  readonly maxSafeIdBytes: number
  readonly sizeBoundaryIds: readonly number[]
  readonly invalidIds: readonly number[]
  readonly sparseIdLists: readonly SparseIdsCase[]
  readonly nonCanonicalPayloads: readonly PayloadRejectionCase[]
  readonly invalidVarintPayloads: readonly PayloadRejectionCase[]
  readonly invalidVarintMessage: string
  readonly reference: Leb128Reference
  readonly nearBoundarySpan: number
  readonly smallIdMax: number
  readonly maxPropertyIds: number
  readonly maxPropertyPayloadBytes: number
  readonly maxPropertySuffixBytes: number
}

export interface CodecIdKnownAnswer {
  readonly source: VectorSource
  readonly id: number
}

export interface BytesKnownAnswer {
  readonly source: VectorSource
  readonly hex: string
}

export interface ByteViewCase {
  readonly label: string
  readonly allocate: (bytes: readonly number[]) => Uint8Array
}

export interface BytesFixtures {
  readonly codecId: CodecIdKnownAnswer
  readonly knownAnswers: readonly BytesKnownAnswer[]
  readonly viewCases: readonly ByteViewCase[]
  readonly maxPropertyBytes: number
  readonly maxPropertyMarginBytes: number
}

export interface BucketCase {
  readonly source: VectorSource
  readonly length: number
  readonly bucket: number
}

export interface PaddingKnownAnswer {
  readonly source: VectorSource
  readonly payloadHex: string
  readonly bucket: number
  readonly paddedHex: string
}

export interface PaddingOverflowCase {
  readonly source: VectorSource
  readonly length: number
}

export interface PaddingRejectionCase {
  readonly label: string
  readonly source: VectorSource
  readonly hex: string
}

export interface BucketNormalizationCase {
  readonly label: string
  readonly source: VectorSource
  readonly pad: BucketSizes
  readonly buckets: readonly number[]
}

export interface BucketRejectionCase {
  readonly label: string
  readonly source: VectorSource
  readonly pad: BucketSizes
}

export interface PaddingOutcome {
  readonly payloadHex?: string
}

export interface PaddingPropertyCase {
  readonly buckets: readonly number[]
  readonly payload: Uint8Array
}

export enum InvalidBucketBoundary {
  JustAboveLargest = 'a size one byte above the largest allowed size',
  FarAboveLargest = 'a size more than one byte above the largest allowed size',
  BeyondInt32 = 'a safe integer size of 2^31 bytes or more',
  AboveLargestAlone = 'a single size above the largest allowed size',
  AboveLargestInList = 'a size above the largest allowed size in a list',
}

export enum AllowedBucketBoundary {
  LargestAlone = 'the largest allowed size alone',
  LargestInList = 'the largest allowed size in a list',
}

export type BucketSizesCheck = (pad: BucketSizes) => boolean

export interface Iso7816Reference {
  readonly marker: number
  readonly markerHex: string
  readonly zeroHex: string
  readonly paddedHex: RegExp
  readonly maxByte: number
  readonly markerLength: number
}

export interface PaddingFixtures {
  readonly buckets: readonly number[]
  readonly bucketCases: readonly BucketCase[]
  readonly knownAnswers: readonly PaddingKnownAnswer[]
  readonly overflowCases: readonly PaddingOverflowCase[]
  readonly invalidPaddings: readonly PaddingRejectionCase[]
  readonly normalizationCases: readonly BucketNormalizationCase[]
  readonly invalidBuckets: readonly BucketRejectionCase[]
  readonly invalidBucketSizes: readonly number[]
  readonly largestBucketSize: number
  readonly firstSizeBeyondInt32: number
  readonly reference: Iso7816Reference
  readonly maxPropertyBuckets: number
  readonly maxPropertyBucketBytes: number
  readonly duplicateProneBucketMax: number
  readonly maxPropertyOverflowBytes: number
  readonly maxPropertyPaddedBytes: number
  readonly maxPropertyZeroBytes: number
  readonly statisticsSuffix: RegExp
  readonly propertyRuns: number
}

export interface HeaderKnownAnswer {
  readonly label: string
  readonly source: VectorSource
  readonly header: Header
  readonly length: number
  readonly hex: string
}

export interface HeaderRejectionCase {
  readonly label: string
  readonly source: VectorSource
  readonly headerHex: string
  readonly bodyLength: number
  readonly mode: Mode
}

export interface ConcatKnownAnswer {
  readonly source: VectorSource
  readonly partsHex: readonly string[]
  readonly hex: string
}

export interface HeaderBits {
  readonly version: number
  readonly modeBits: number
  readonly expires: boolean
  readonly padded: boolean
}

export interface TokenCase {
  readonly mode: Mode
  readonly token: Uint8Array
}

export enum HeaderOutcomeKind {
  Accepted = 'accepted',
  Rejected = 'rejected',
}

export interface AcceptedHeaderOutcome {
  readonly kind: HeaderOutcomeKind.Accepted
  readonly header: ParsedHeader
}

export interface RejectedHeaderOutcome {
  readonly kind: HeaderOutcomeKind.Rejected
  readonly rejection: `${LacreErrorName}`
}

export type HeaderOutcome = AcceptedHeaderOutcome | RejectedHeaderOutcome

export type HeaderParser = (tokenCase: TokenCase) => HeaderOutcome

export type ModeBitsFor = (mode: Mode) => Arbitrary<number>

export type LengthFor = (minLength: number) => Arbitrary<number>

export interface HeaderReference {
  readonly version: number
  readonly maxVersion: number
  readonly maxModeBits: number
  readonly versionWeight: number
  readonly modeWeight: number
  readonly expiresWeight: number
  readonly paddedWeight: number
  readonly wireModes: Readonly<Record<Mode, number>>
  readonly nonceLengths: Readonly<Record<Mode, number>>
  readonly tagLength: number
  readonly baseHeaderLength: number
  readonly expiryLength: number
  readonly maxByte: number
  readonly maxExpiry: number
  readonly radix: number
  readonly byteHexWidth: number
  readonly expiryHexWidth: number
  readonly versionRejection: `${LacreErrorName}`
  readonly tamperedRejection: `${LacreErrorName}`
}

export interface FormatFixtures {
  readonly knownAnswers: readonly HeaderKnownAnswer[]
  readonly versionRejections: readonly HeaderRejectionCase[]
  readonly headerRejections: readonly HeaderRejectionCase[]
  readonly concatKnownAnswers: readonly ConcatKnownAnswer[]
  readonly keyIdBoundaries: readonly number[]
  readonly codecIdBoundaries: readonly number[]
  readonly expiryBoundaries: readonly number[]
  readonly otherVersionBoundaries: readonly number[]
  readonly everyFirstByte: readonly number[]
  readonly longTokenLength: number
  readonly reference: HeaderReference
  readonly maxPropertyExtraBytes: number
  readonly maxPropertyMarginBytes: number
  readonly maxPropertyParts: number
  readonly maxPropertyPartBytes: number
  readonly nonEmptyTokenWeight: number
  readonly emptyTokenWeight: number
}

export interface KeyFixtures {
  readonly masterKey1: Uint8Array
  readonly masterKey2: Uint8Array
}

export interface SubkeyCase {
  readonly source: VectorSource
  readonly mode: Mode
  readonly subkeyHex: string
}

export interface SubkeyInfoCase {
  readonly source: VectorSource
  readonly mode: Mode
  readonly infoHex: string
}

export interface HkdfKnownAnswer {
  readonly source: VectorSource
  readonly ikmHex: string
  readonly infoHex: string
  readonly okmHex: string
}

export interface HkdfModeCase extends HkdfKnownAnswer {
  readonly mode: Mode
}

export interface SubkeyProbe {
  readonly data: Uint8Array
  readonly nonce: Uint8Array
}

export interface SubkeyUseCase {
  readonly source: VectorSource
  readonly mode: Mode
}

export interface WebCryptoKeyUse {
  readonly algorithm: HmacImportParams | Algorithm
  readonly usages: readonly KeyUsage[]
}

export type SubkeyFingerprint = (subkey: CryptoKey) => Promise<Uint8Array>

export type ReferenceFingerprint = (subkey: Uint8Array) => string

export interface HmacKnownAnswer {
  readonly label: string
  readonly source: VectorSource
  readonly keyHex: string
  readonly dataHex: string
  readonly tagHex: string
}

export interface GcmKnownAnswer {
  readonly label: string
  readonly source: VectorSource
  readonly keyHex: string
  readonly nonceHex: string
  readonly plaintextHex: string
  readonly additionalDataHex: string
  readonly sealedHex: string
}

export interface EqualityCase {
  readonly label: string
  readonly source: VectorSource
  readonly leftHex: string
  readonly rightHex: string
  readonly equal: boolean
}

export interface ByteInput {
  readonly content: Uint8Array
  readonly view: Uint8Array
}

export interface ByteInputPair {
  readonly left: ByteInput
  readonly right: ByteInput
}

export interface PurposeCase {
  readonly mode: Mode
  readonly purpose: string
}

export interface GcmInput {
  readonly key: ByteInput
  readonly nonce: ByteInput
  readonly plaintext: ByteInput
  readonly additionalData: ByteInput
}

export interface GcmOpening {
  readonly key: Uint8Array
  readonly nonce: Uint8Array
  readonly sealed: Uint8Array
  readonly additionalData: Uint8Array
}

export type GcmOpeningField = keyof GcmOpening

export interface BitFlip {
  readonly field: GcmOpeningField
  readonly bit: number
}

export interface CryptoReference {
  readonly infoLabel: string
  readonly infoSeparator: number
  readonly wireModes: Readonly<Record<Mode, number>>
  readonly hash: string
  readonly cipher: CipherGCMTypes
  readonly textEncoding: BufferEncoding
  readonly keyLength: number
  readonly subkeyLength: number
  readonly nonceLength: number
  readonly tagLength: number
  readonly minPurposeBytes: number
  readonly maxPurposeBytes: number
  readonly maxPurposeCodePoints: number
  readonly purposeFiller: string
  readonly bitsPerByte: number
  readonly maxByte: number
  readonly webCryptoKeys: Readonly<Record<Mode, WebCryptoKeyUse>>
  readonly rawKeyFormat: 'raw'
}

export interface CryptoFixtures {
  readonly hkdfKnownAnswers: readonly HkdfKnownAnswer[]
  readonly subkeyInfos: readonly SubkeyInfoCase[]
  readonly hmacKnownAnswers: readonly HmacKnownAnswer[]
  readonly gcmKnownAnswers: readonly GcmKnownAnswer[]
  readonly equalityCases: readonly EqualityCase[]
  readonly purposeBoundaries: readonly string[]
  readonly viewCases: readonly ByteViewCase[]
  readonly headerLengths: readonly number[]
  readonly subkeyProbe: SubkeyProbe
  readonly subkeyUseCases: readonly SubkeyUseCase[]
  readonly nonceDraws: number
  readonly reference: CryptoReference
  readonly maxPropertyDataBytes: number
  readonly maxPropertyAdditionalDataBytes: number
  readonly maxPropertyMarginBytes: number
  readonly maxPropertyExtraBytes: number
  readonly emptyDataWeight: number
  readonly nonEmptyDataWeight: number
}

export interface KeyringConfigCase {
  readonly label: string
  readonly source: VectorSource
  readonly config: KeyringConfig
}

export interface KeyResolutionCase {
  readonly label: string
  readonly source: VectorSource
  readonly keyId: number
  readonly key: Uint8Array
}

export type ByteIterator = Uint8Array[typeof Symbol.iterator]

export interface KeyTextEntry {
  readonly keyIdText: string
  readonly key: Uint8Array
}

export interface KeyEntry {
  readonly keyId: number
  readonly key: Uint8Array
}

export interface KeyringPropertyCase {
  readonly entries: readonly KeyEntry[]
  readonly config: KeyringConfig
  readonly keyId: number
}

export interface KeyringReference {
  readonly keyLength: number
  readonly keyIdMask: number
  readonly keyIdCount: number
}

export type KeyringRender = (keys: Keyring) => string

export interface KeyringRenderingCase {
  readonly label: string
  readonly render: KeyringRender
}

export interface KeyDisclosureFixtures {
  readonly keyText: string
  readonly key: Uint8Array
  readonly activeKeyId: number
  readonly json: string
  readonly textEncoding: BufferEncoding
  readonly whitespace: RegExp
  readonly renderings: readonly KeyringRenderingCase[]
}

export interface KeyringFixtures {
  readonly standard: Keyring
  readonly rotated: Keyring
  readonly revoked: Keyring
  readonly keyless: Keyring
  readonly rotatedActiveKeyId: number
  readonly rotatedResolutions: readonly KeyResolutionCase[]
  readonly unlistedKeyId: number
  readonly revokedKeyId: number
  readonly validConfigs: readonly KeyringConfigCase[]
  readonly invalidConfigs: readonly KeyringConfigCase[]
  readonly invalidKeyLengths: readonly number[]
  readonly viewCases: readonly ByteViewCase[]
  readonly keyIdBoundaries: readonly number[]
  readonly invalidActiveKeyIds: readonly number[]
  readonly keyLengthBoundaries: readonly number[]
  readonly nonCanonicalKeyIdTexts: readonly string[]
  readonly passphrase: string
  readonly marginByte: number
  readonly reference: KeyringReference
  readonly maxPropertyKeyId: number
  readonly maxPropertyKeyLength: number
  readonly maxPropertyKeys: number
  readonly maxPropertyMarginBytes: number
  readonly resolverFailure: Error
  readonly disclosure: KeyDisclosureFixtures
}

export type ByteViewChange = (view: DataView) => void

export interface FavoriteValues {
  readonly favorites: readonly number[]
}

export interface KnownTokenCase {
  readonly source: VectorSource
  readonly mode: Mode
  readonly token: string
}

export interface OverheadCase {
  readonly source: VectorSource
  readonly mode: Mode
  readonly overhead: number
}

export interface ModeMismatchCase {
  readonly source: VectorSource
  readonly issued: Mode
  readonly expected: Mode
}

export interface PurposeRejectionCase {
  readonly label: string
  readonly source: VectorSource
  readonly purpose: string
}

export interface CodecOutputCase {
  readonly label: string
  readonly disguise: (payload: Uint8Array) => Uint8Array
}

export interface ForeignRealm {
  readonly runInNewContext: (code: string) => Uint8Array
}

export type Mutable<Shape> = {
  -readonly [Key in keyof Shape]: Shape[Key]
}

export type MutableKeyring = Mutable<Keyring>

export type MutableEncodeOptions = Mutable<EncodeOptions<readonly number[]>>

export type MutableDecodeOptions = Mutable<DecodeOptions<FavoriteValues>>

export type MutableFavoriteCodecs = Mutable<CodecRecord<FavoriteValues>>

export interface EncodeInputs {
  readonly ids: number[]
  readonly keys: MutableKeyring
  readonly options: MutableEncodeOptions
}

export interface DecodeInputs {
  readonly codecs: MutableFavoriteCodecs
  readonly options: MutableDecodeOptions
}

export interface InputChange<Inputs> {
  readonly label: string
  readonly change: (inputs: Inputs) => void
}

export interface ReferenceTokenInput {
  readonly mode: Mode
  readonly keyId: number
  readonly codecId: number
  readonly masterKey: Uint8Array
  readonly purpose: string
  readonly payload: Uint8Array
  readonly nonce: Uint8Array
  readonly padded: boolean
  readonly firstByte?: number
}

export type ReferenceProtection = (
  subkey: Uint8Array,
  header: Uint8Array,
  payload: Uint8Array,
  nonce: Uint8Array,
) => Uint8Array

export interface EnvelopeReference {
  readonly tokenEncoding: BufferEncoding
  readonly reservedCodecId: number
  readonly firstSurrogate: number
  readonly firstLowSurrogate: number
  readonly lastSurrogate: number
}

export enum PurposeBoundary {
  LoneHighSurrogate = 'a lone high surrogate',
  LoneLowSurrogate = 'a lone low surrogate',
  GeneratedSurrogatePair = 'a valid surrogate pair formed from two generated units',
  LongerThanAllowed = 'a purpose of more UTF-8 bytes than allowed',
}

export type CodeUnitCheck = (codeUnit: number) => boolean

export type PurposeBoundaryCheck = (units: readonly string[]) => boolean

export interface NonceDrawCase {
  readonly source: VectorSource
  readonly mode: Mode
  readonly drawnLengths: readonly number[]
}

export interface EnvelopeFixtures {
  readonly nonceDrawCases: readonly NonceDrawCase[]
  readonly ids: readonly number[]
  readonly unsortedIds: readonly number[]
  readonly payloadHex: string
  readonly otherPurpose: string
  readonly maxPurpose: string
  readonly surrogatePairPurpose: string
  readonly favorites: EncodeOptions<readonly number[]>
  readonly favoritesDecoding: DecodeOptions<FavoriteValues>
  readonly favoritesEntry: Decoded<FavoriteValues>
  readonly knownTokens: readonly KnownTokenCase[]
  readonly overheads: readonly OverheadCase[]
  readonly invalidPurposes: readonly PurposeRejectionCase[]
  readonly modeMismatches: readonly ModeMismatchCase[]
  readonly validCodecIdBoundaries: readonly number[]
  readonly invalidCodecIds: readonly number[]
  readonly nonByteOutputs: readonly CodecOutputCase[]
  readonly outputMargin: Uint8Array
  readonly foreignPayloadScript: string
  readonly encodeInputChanges: readonly InputChange<EncodeInputs>[]
  readonly decodeInputChanges: readonly InputChange<DecodeInputs>[]
  readonly reference: EnvelopeReference
  readonly maxPropertyPayloadBytes: number
  readonly maxPropertyCodecId: number
  readonly maxPropertyPurposeCodePoints: number
  readonly maxPropertyPurposeFill: number
  readonly statisticsSuffix: RegExp
  readonly propertyRuns: number
  readonly invalidModes: InvalidModeFixtures
}

export interface ProgrammingErrorShape {
  readonly constructor: typeof TypeError
  readonly message: string
}

export interface ResolutionCounter {
  readonly keys: Keyring
  readonly resolutions: () => number
}

export interface ModeScript {
  readonly label: string
  readonly script: string
}

export interface InvalidModeFixtures {
  readonly source: VectorSource
  readonly rejection: ProgrammingErrorShape
  readonly modes: readonly ModeScript[]
  readonly validModes: Readonly<Record<Mode, ModeScript>>
  readonly invalidPurpose: string
  readonly resolutionCounter: () => ResolutionCounter
  readonly resolutionsBeforeRejection: number
}

export type ModeEncoder = (
  call: typeof encode,
  value: readonly number[],
  options: EncodeOptions<readonly number[]>,
) => Promise<string>

export type ModeDecoder = (
  call: typeof decode,
  token: string,
  options: DecodeOptions<FavoriteValues>,
) => Promise<Decoded<FavoriteValues>>

export interface ModeEncoderRealm {
  readonly runInNewContext: (code: string) => ModeEncoder
}

export interface ModeDecoderRealm {
  readonly runInNewContext: (code: string) => ModeDecoder
}

export type TokenAlteration = (token: string) => string

export interface TokenAlterationCase {
  readonly label: string
  readonly source: VectorSource
  readonly alter: TokenAlteration
  readonly hex: string
}

export interface TokensReference {
  readonly textEncoding: BufferEncoding
  readonly hexEncoding: BufferEncoding
}

export interface TokensFixtures {
  readonly source: VectorSource
  readonly tokenText: string
  readonly tokenHex: string
  readonly alterations: readonly TokenAlterationCase[]
  readonly otherCodecs: CodecRecord<FileValues>
  readonly verdictAlterations: readonly AlteredToken[]
  readonly verdicts: readonly AlterationVerdict[]
  readonly shortToken: string
  readonly shortTokenLengthChanges: readonly AlteredToken[]
  readonly shortTokenRejections: readonly AlterationVerdict[]
  readonly unreachableKeys: Keyring
  readonly reference: TokensReference
}

export enum ExpiryBoundary {
  DecodedAtLimit = 'decoded at expiry plus tolerance',
  DecodedOneSecondLate = 'decoded one second after that',
  ExpiryAtMaximum = 'expiry at 2^32 - 1',
  ZeroTolerance = 'clock tolerance 0',
}

export type DecodedField = keyof Decoded<FavoriteValues>

export interface DecodedKnownAnswer {
  readonly source: VectorSource
  readonly entry: Decoded<FavoriteValues>
}

export interface ExpiryHeaderKnownAnswer {
  readonly source: VectorSource
  readonly mode: Mode
  readonly now: number
  readonly expiresIn: number
  readonly headerHex: string
}

export interface ToleranceCase {
  readonly source: VectorSource
  readonly overdue: number
  readonly clockTolerance: number
}

export interface ToleranceRejectionCase {
  readonly source: VectorSource
  readonly clockTolerance: number
}

export interface ForgedExpiryCase {
  readonly source: VectorSource
  readonly expiresAt: number
  readonly decodedAfter: number
}

export interface IssueClockRejectionCase {
  readonly source: VectorSource
  readonly now: number
  readonly expiresIn: number
}

export interface SystemClockFixtures {
  readonly source: VectorSource
  readonly lastIssueInstant: Date
  readonly headerHex: string
  readonly lastValidInstant: Date
  readonly firstExpiredInstant: Date
}

export interface ExpiryPropertyCase {
  readonly mode: Mode
  readonly issuedAt: number
  readonly lifetime: number
  readonly clockTolerance: number
  readonly decodedAt: number
}

export type ExpiryBoundaryCheck = (expiryCase: ExpiryPropertyCase) => boolean

export interface ExpiryReference {
  readonly oneSecond: number
  readonly noTolerance: number
  readonly statisticsSuffix: RegExp
}

export interface ExpiryFixtures {
  readonly lifetime: number
  readonly expiredAfter: number
  readonly farFuture: number
  readonly expiring: EncodeOptions<readonly number[]>
  readonly expiringDecode: DecodedKnownAnswer
  readonly expiryField: DecodedField
  readonly headers: readonly ExpiryHeaderKnownAnswer[]
  readonly coveredByTolerance: ToleranceCase
  readonly acceptedTolerances: readonly ToleranceCase[]
  readonly rejectedTolerances: readonly ToleranceCase[]
  readonly forgedExpiries: readonly ForgedExpiryCase[]
  readonly invalidLifetimes: readonly number[]
  readonly invalidIssueClocks: readonly IssueClockRejectionCase[]
  readonly invalidTolerances: readonly ToleranceRejectionCase[]
  readonly systemClock: SystemClockFixtures
  readonly reference: ExpiryReference
  readonly shortestLifetime: number
  readonly toleranceBoundaries: readonly number[]
  readonly decodeOffsetBoundaries: readonly number[]
  readonly maxPropertyTolerance: number
  readonly maxPropertyDecodeOffset: number
  readonly propertyRuns: number
}

export interface FileValues {
  readonly files: Uint8Array
}

export interface PaddedRoundTripCase {
  readonly source: VectorSource
  readonly payloadHex: string
}

export interface PaddedEncodeInputs {
  readonly buckets: number[]
  readonly options: MutableEncodeOptions
}

export enum PaddingBoundary {
  FillsBucket = 'payload one byte short of a bucket',
  NextBucket = 'payload as long as a smaller bucket',
  OverflowsLargest = 'payload as long as the largest bucket',
  EmptyPayload = 'empty payload',
  WithExpiry = 'token with an expiry',
  WithoutExpiry = 'token without expiry',
}

export type LifetimeOption = Pick<EncodeOptions<Uint8Array>, 'expiresIn'>

export interface PaddingEnvelopeCase {
  readonly mode: Mode
  readonly pad: BucketSizes
  readonly lifetime: LifetimeOption
  readonly payload: Uint8Array
}

export type PaddingBoundaryCheck = (paddingCase: PaddingEnvelopeCase) => boolean

export interface PaddedTokenOutcome {
  readonly tokenLength?: number
  readonly firstByteHex?: string
}

export interface PaddingEnvelopeFixtures {
  readonly files: EncodeOptions<Uint8Array>
  readonly filesDecoding: DecodeOptions<FileValues>
  readonly sealedFavorites: EncodeOptions<readonly number[]>
  readonly shortIds: readonly number[]
  readonly longIds: readonly number[]
  readonly favoriteBuckets: readonly number[]
  readonly paddedFavorites: BytesKnownAnswer
  readonly unsortedBuckets: readonly number[]
  readonly paddedRoundTrips: readonly PaddedRoundTripCase[]
  readonly encodeInputChanges: readonly InputChange<PaddedEncodeInputs>[]
  readonly statisticsSuffix: RegExp
  readonly propertyRuns: number
}

export enum IssuedToken {
  Favorites = 'favorites',
  InvalidPadding = 'invalid padding',
  FailingCodec = 'failing codec',
}

export type TokenIssuer = (mode: Mode) => Promise<string>

export interface TamperingValues {
  readonly favorites: readonly number[]
  readonly files: Uint8Array
  readonly failing: Uint8Array
}

export interface DecodeAttempt {
  readonly token: string
  readonly options: DecodeOptions<TamperingValues>
}

export type AttemptChange = (attempt: DecodeAttempt) => DecodeAttempt

export interface RejectionShape {
  readonly constructor: typeof TamperedError
  readonly name: `${LacreErrorName}`
  readonly message: string
  readonly cause?: Error
}

export interface TamperingCase {
  readonly label: string
  readonly source: VectorSource
  readonly issued: IssuedToken
  readonly change: AttemptChange
  readonly rejection: RejectionShape
}

export type ErrorField = keyof Error

export interface UnknownVersionCase {
  readonly label: string
  readonly source: VectorSource
  readonly alter: TokenAlteration
}

export interface DuplicateCodecValues {
  readonly first: readonly number[]
  readonly second: Uint8Array
  readonly third: Uint8Array
}

export type DuplicateCodecsFactory = () => CodecRecord<DuplicateCodecValues>

export interface NumericNamedCodecValues {
  readonly 7: readonly number[]
}

export interface SymbolNamedCodecValues {
  readonly ids: readonly number[]
}

export type SymbolNamedCodecsFactory = () => CodecRecord<SymbolNamedCodecValues>

export interface SymbolNamedCodecsCase {
  readonly label: string
  readonly source: VectorSource
  readonly alter: TokenAlteration
  readonly codecs: SymbolNamedCodecsFactory
}

export interface DuplicateCodecsCase {
  readonly label: string
  readonly source: VectorSource
  readonly alter: TokenAlteration
  readonly codecs: DuplicateCodecsFactory
}

export interface TokenRespelling {
  readonly source: VectorSource
  readonly respell: TokenAlteration
}

export interface NamedCodecValues {
  readonly legacy: Uint8Array
  readonly current: readonly number[]
}

export interface NamedCodecKnownAnswer {
  readonly source: VectorSource
  readonly entry: Decoded<NamedCodecValues>
}

export interface InheritedPropertyCase {
  readonly label: string
  readonly source: VectorSource
  readonly name: PropertyKey
  readonly inherited: PropertyDescriptor
}

export interface IdReadCounter {
  readonly codec: Codec<readonly number[]>
  readonly reads: () => number
}

export interface IdReadsKnownAnswer {
  readonly source: VectorSource
  readonly perCall: number
}

export interface CodecsEnvelopeFixtures {
  readonly messageSource: VectorSource
  readonly failingCodec: Codec<Uint8Array>
  readonly codecFailure: Error
  readonly invalidPadding: PaddingRejectionCase
  readonly tamperingDecoding: DecodeOptions<TamperingValues>
  readonly respelling: TokenRespelling
  readonly tamperings: readonly TamperingCase[]
  readonly codecFailureTampering: TamperingCase
  readonly unknownVersions: readonly UnknownVersionCase[]
  readonly duplicateCodecs: readonly DuplicateCodecsCase[]
  readonly symbolNamedCodecs: readonly SymbolNamedCodecsCase[]
  readonly codecNameMessage: string
  readonly namedDecoding: DecodeOptions<NamedCodecValues>
  readonly namedEntry: NamedCodecKnownAnswer
  readonly inheritedProperties: readonly InheritedPropertyCase[]
  readonly idReadCounter: () => IdReadCounter
  readonly idReads: IdReadsKnownAnswer
}

export interface ResolverFailureCase {
  readonly label: string
  readonly source: VectorSource
  readonly keys: Keyring
}

export enum RotationBoundary {
  IssuedUnderLowest = 'a token issued under key id 0, in the keyring',
  IssuedUnderHighest = 'a token issued under key id 255, in the keyring',
  IssuedUnderRetired = 'a token issued under a key of the keyring that is not active',
  IssuedNextToKeyring = 'a token issued under a key id next to one of the keyring, not in it',
  SingleKey = 'a keyring of one key',
}

export interface RotationPropertyCase {
  readonly mode: Mode
  readonly keyIds: readonly number[]
  readonly activeKeyId: number
  readonly issuedKeyId: number
}

export type RotationBoundaryCheck = (rotationCase: RotationPropertyCase) => boolean

export interface KeyIdOutcome {
  readonly keyId?: number
}

export interface RotationReference {
  readonly keyIdOffset: number
  readonly lowestKeyId: number
  readonly highestKeyId: number
  readonly singleKey: number
  readonly adjacentStep: number
}

export interface RotationFixtures {
  readonly retiredEntry: DecodedKnownAnswer
  readonly activeEntry: DecodedKnownAnswer
  readonly liveKeys: readonly KeyEntry[]
  readonly resolverFailures: readonly ResolverFailureCase[]
  readonly reference: RotationReference
  readonly statisticsSuffix: RegExp
  readonly propertyRuns: number
}

export enum AlterationOutcome {
  Accepted = 'accepted',
  Rejected = 'rejected',
  PassedTag = 'passed the tag',
  Unexpected = 'not a decode error',
}

export enum AlterationKind {
  BitFlipped = 'bit flipped',
  CutToLength = 'cut to length',
  ByteAppended = 'byte appended',
}

export type FailureOutcomes = Readonly<Record<`${LacreErrorName}`, AlterationOutcome>>

export interface FailureStages {
  readonly source: VectorSource
  readonly outcomes: FailureOutcomes
}

export interface Alteration {
  readonly kind: AlterationKind
  readonly at: number
}

export interface AlteredToken {
  readonly alteration: Alteration
  readonly token: string
}

export interface AlterationVerdict {
  readonly alteration: Alteration
  readonly outcome: AlterationOutcome
}

export interface AlterationCheck<Values> {
  readonly options: DecodeOptions<Values>
  readonly now: number
  readonly outcomes: FailureOutcomes
}

export type FlagOptions = Pick<EncodeOptions<readonly number[]>, 'expiresIn' | 'pad'>

export interface FlagCombinationCase {
  readonly label: string
  readonly source: VectorSource
  readonly options: FlagOptions
}

export interface TamperingFixtures {
  readonly flagCombinations: readonly FlagCombinationCase[]
  readonly failureStages: FailureStages
}

export { SortDirection }
export type { Cursor }

export interface CursorValues {
  readonly cursor: Cursor
}

export interface CursorRejectionCase {
  readonly label: string
  readonly source: VectorSource
  readonly cursor: Cursor
}

export interface CodecFailureShape {
  readonly constructor: RangeErrorConstructor
  readonly message: string
}

export interface CodecRejectionShape extends Omit<RejectionShape, 'cause'> {
  readonly cause: CodecFailureShape
}

export interface MalformedCursorCase {
  readonly label: string
  readonly source: VectorSource
  readonly hex: string
  readonly rejection: CodecRejectionShape
}

export interface CursorEntryKnownAnswer {
  readonly source: VectorSource
  readonly entry: Decoded<CursorValues>
}

export interface CursorFixtures {
  readonly codecId: CodecIdKnownAnswer
  readonly value: Cursor
  readonly knownAnswer: BytesKnownAnswer
  readonly roundTrips: readonly Cursor[]
  readonly invalidCursors: readonly CursorRejectionCase[]
  readonly invalidPayloads: readonly PayloadRejectionCase[]
  readonly page: EncodeOptions<Cursor>
  readonly pageDecoding: DecodeOptions<CursorValues>
  readonly pageEntry: CursorEntryKnownAnswer
  readonly otherPurpose: string
  readonly otherCodecs: CodecRecord<FavoriteValues>
  readonly malformedPayloads: readonly MalformedCursorCase[]
}

export interface PublicApiFixtures {
  readonly source: VectorSource
  readonly runtimeExports: readonly string[]
}

export interface PublicTypeExports {
  readonly bucketSizes: BucketSizes
  readonly codec: Codec<readonly number[]>
  readonly codecs: CodecRecord<FavoriteValues>
  readonly decoded: Decoded<FavoriteValues>
  readonly decodedEntry: DecodedEntry<keyof FavoriteValues, readonly number[]>
  readonly decodedMap: DecodedMap<FavoriteValues>
  readonly decodeOptions: DecodeOptions<FavoriteValues>
  readonly encodeOptions: EncodeOptions<readonly number[]>
  readonly keyLookup: KeyLookup
  readonly keyring: Keyring
  readonly keyringConfig: KeyringConfig
}

export type GeneratedPositiveField = keyof Pick<IssuedVector, 'now' | 'nonce' | 'token'>

export type IdSetVectorCase = Omit<IdSetVector, GeneratedPositiveField>

export type BytesVectorCase = Omit<BytesVector, GeneratedPositiveField>

export type PositiveVectorCase = IdSetVectorCase | BytesVectorCase

export enum VectorTokenOriginKind {
  Altered = 'altered',
  Bytes = 'bytes',
  Reference = 'reference',
}

export interface AlteredVectorToken {
  readonly kind: VectorTokenOriginKind.Altered
  readonly from: PositiveVectorCase
  readonly alter: TokenAlteration
}

export interface BytesVectorToken {
  readonly kind: VectorTokenOriginKind.Bytes
  readonly hex: string
}

export interface ReferenceVectorToken {
  readonly kind: VectorTokenOriginKind.Reference
  readonly input: ReferenceTokenInput
}

export type VectorTokenOrigin = AlteredVectorToken | BytesVectorToken | ReferenceVectorToken

export type GeneratedNegativeField = keyof Pick<NegativeVector, 'now' | 'token'>

export interface NegativeVectorCase extends Omit<NegativeVector, GeneratedNegativeField> {
  readonly now?: number
  readonly origin: VectorTokenOrigin
}

export interface VectorCaseFixtures {
  readonly publishedKeys: readonly KeyEntry[]
  readonly unpublishedKeys: readonly KeyEntry[]
  readonly positive: readonly PositiveVectorCase[]
  readonly negative: readonly NegativeVectorCase[]
}

export type LacreErrorClass = new () => LacreError

export interface VectorValues {
  readonly [VectorCodec.IdSet]: readonly number[]
  readonly [VectorCodec.Bytes]: Uint8Array
}

export type VectorCodecValues = {
  readonly [Name in VectorCodec]: Pick<VectorValues, Name>
}

export type AllowedVectorValues = VectorCodecValues[VectorCodec] | Pick<VectorValues, never>

export type DecodedVectorExpiry = Pick<Decoded<VectorValues>, 'expiresAt'>

export type VectorCodecEntries = {
  readonly [Name in VectorCodec]: CodecRecord<VectorCodecValues[Name]>
}

export interface VectorTestFixtures {
  readonly codecs: VectorCodecEntries
  readonly errors: Readonly<Record<VectorErrorName, LacreErrorClass>>
  readonly zeroNonce: Uint8Array
  readonly millisecondsPerSecond: number
}

export interface Fixtures {
  readonly errors: readonly ErrorCase[]
  readonly base64url: Base64UrlFixtures
  readonly hex: HexFixtures
  readonly idSet: IdSetFixtures
  readonly bytes: BytesFixtures
  readonly padding: PaddingFixtures
  readonly format: FormatFixtures
  readonly purpose: string
  readonly causeField: ErrorField
  readonly context: EncodeContext
  readonly vectorNonce: Uint8Array
  readonly keys: KeyFixtures
  readonly subkeys: readonly SubkeyCase[]
  readonly crypto: CryptoFixtures
  readonly keyring: KeyringFixtures
  readonly envelope: EnvelopeFixtures
  readonly tokens: TokensFixtures
  readonly expiry: ExpiryFixtures
  readonly paddingEnvelope: PaddingEnvelopeFixtures
  readonly codecsEnvelope: CodecsEnvelopeFixtures
  readonly rotation: RotationFixtures
  readonly tampering: TamperingFixtures
  readonly cursor: CursorFixtures
  readonly publicApi: PublicApiFixtures
  readonly vectorCases: VectorCaseFixtures
  readonly vectors: VectorTestFixtures
}
