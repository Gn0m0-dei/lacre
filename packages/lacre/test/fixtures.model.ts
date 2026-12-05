import type { LacreError } from '#lacre/errors.js'
import type { LacreErrorName } from '#lacre/lacre.model.js'

export interface ErrorCase {
  readonly create: (options: ErrorOptions) => LacreError
  readonly name: `${LacreErrorName}`
  readonly message: string
}

export enum VectorSource {
  Rfc4648Section5Alphabet = 'computed from the RFC 4648 section 5 alphabet',
  Rfc4648Section10 = 'RFC 4648 section 10',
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
}

export interface Fixtures {
  readonly errors: readonly ErrorCase[]
  readonly base64url: Base64UrlFixtures
  readonly hex: HexFixtures
}
