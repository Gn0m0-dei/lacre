export enum Mode {
  Sign = 'sign',
  Seal = 'seal',
}

export enum BuiltinCodecId {
  IdSet = 0x01,
  Bytes = 0x02,
}

export enum LacreErrorName {
  Lacre = 'LacreError',
  Tampered = 'TamperedError',
  Expired = 'ExpiredError',
  UnknownKey = 'UnknownKeyError',
  UnknownCodec = 'UnknownCodecError',
  Version = 'VersionError',
  PaddingOverflow = 'PaddingOverflowError',
}

export type BucketSizes = number | readonly number[]

export interface Codec<Value> {
  readonly id: number
  readonly encode: (value: Value) => Uint8Array
  readonly decode: (bytes: Uint8Array) => Value
}

export interface VarintReading {
  values: number[]
  readonly value: number
  readonly scale: number
  readonly length: number
}

export interface IdGaps {
  gaps: number[]
  readonly next: number
}

export type CodecRecord<Values> = {
  readonly [Name in keyof Values]: Codec<Values[Name]>
}

export interface AllowedCodec<Values, Name extends keyof Values> {
  readonly name: Name
  readonly codec: Codec<Values[Name]>
}

export type AllowedCodecMap<Values> = {
  readonly [Name in keyof Values]: AllowedCodec<Values, Name>
}

export type CodecName<Values> = Extract<keyof Values, string>

export type AllowedCodecEntry<Values> = AllowedCodecMap<Values>[CodecName<Values>]

export interface KeyLookup {
  readonly key?: Uint8Array
}

export interface Keyring {
  readonly activeKeyId: number
  readonly resolve: (keyId: number) => Promise<KeyLookup>
}

export interface KeyringConfig {
  readonly active: number
  readonly keys: Readonly<Record<number, Uint8Array>>
}

export interface EncodeOptions<Value> {
  readonly codec: Codec<Value>
  readonly mode: Mode
  readonly keys: Keyring
  readonly purpose: string
  readonly expiresIn?: number
  readonly pad?: BucketSizes
}

export interface DecodeOptions<Values> {
  readonly codecs: CodecRecord<Values>
  readonly mode: Mode
  readonly keys: Keyring
  readonly purpose: string
  readonly clockTolerance?: number
}

export interface DecodedEntry<Name, Value> {
  readonly codec: Name
  readonly value: Value
  readonly keyId: number
  readonly expiresAt?: Date
}

export type DecodedCodecName<Name> = `${Name & Exclude<PropertyKey, symbol>}`

export type DecodedMap<Values> = {
  [Name in keyof Values]: DecodedEntry<DecodedCodecName<Name>, Values[Name]>
}

export type Decoded<Values> = DecodedMap<Values>[keyof Values]

export enum WireMode {
  Sign = 0,
  Seal = 1,
}

export enum HeaderFlag {
  Padded = 0b01,
  Expires = 0b10,
}

export interface Header {
  readonly mode: Mode
  readonly keyId: number
  readonly codecId: number
  readonly padded: boolean
  readonly expiresAt?: number
}

export type HeaderExpiry = Pick<Header, 'expiresAt'>

export interface ParsedHeader extends Header {
  readonly length: number
}

export interface EncodeContext {
  readonly drawNonce: () => Uint8Array
  readonly now: number
}

export interface SubkeyUse {
  readonly algorithm: HmacImportParams | AesDerivedKeyParams
  readonly usages: readonly KeyUsage[]
}

export interface Protection {
  readonly nonceOf: (drawNonce: () => Uint8Array) => Uint8Array
  readonly protect: (
    subkey: CryptoKey,
    header: Uint8Array,
    body: Uint8Array,
    nonce: Uint8Array,
  ) => Promise<Uint8Array>
  readonly open: (subkey: CryptoKey, header: Uint8Array, rest: Uint8Array) => Promise<Uint8Array>
}
