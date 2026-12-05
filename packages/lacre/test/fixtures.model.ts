import type { LacreError } from '#lacre/errors.js'
import type { BucketSizes, LacreErrorName } from '#lacre/lacre.model.js'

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

export interface Iso7816Reference {
  readonly marker: number
  readonly markerHex: string
  readonly zeroHex: string
  readonly paddedHex: RegExp
  readonly maxByte: number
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
  readonly reference: Iso7816Reference
  readonly maxPropertyBuckets: number
  readonly maxPropertyBucketBytes: number
  readonly duplicateProneBucketMax: number
  readonly maxPropertyOverflowBytes: number
  readonly maxPropertyPaddedBytes: number
  readonly maxPropertyZeroBytes: number
}

export interface Fixtures {
  readonly errors: readonly ErrorCase[]
  readonly base64url: Base64UrlFixtures
  readonly hex: HexFixtures
  readonly idSet: IdSetFixtures
  readonly bytes: BytesFixtures
  readonly padding: PaddingFixtures
}
