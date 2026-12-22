export enum LacreErrorName {
  Lacre = 'LacreError',
  InvalidToken = 'InvalidTokenError',
  Expired = 'ExpiredError',
  Version = 'VersionError',
}

export interface LacreOptions {
  readonly passphrase: string | undefined
}

export interface OpenOptions {
  readonly purpose?: string
}

export interface SealOptions extends OpenOptions {
  readonly expiresIn?: number
}

export interface Opened {
  readonly value: LacreValue
  readonly expiresAt?: Date
}

export interface Lacre {
  readonly seal: <Value>(value: Sealable<Value>, options?: SealOptions) => Promise<string>
  readonly open: (token: string, options?: OpenOptions) => Promise<Opened>
}

export interface OpenContext {
  readonly mainKey: Promise<CryptoKey>
  readonly now: number
}

export interface SealContext extends OpenContext {
  readonly random: Uint8Array<ArrayBuffer>
}

export interface TokenParts {
  readonly version: Uint8Array<ArrayBuffer>
  readonly random: Uint8Array<ArrayBuffer>
  readonly sealed: Uint8Array<ArrayBuffer>
}

export interface TokenCipher {
  readonly key: CryptoKey
  readonly params: AesGcmParams
}

export interface Content {
  readonly expiry: number | null
  readonly value: LacreValue
}

export type LacreValue = null | boolean | number | string | readonly LacreValue[] | LacreObject

export interface LacreObject {
  readonly [key: string]: LacreValue
}

export type SealableValue =
  | null
  | boolean
  | number
  | string
  | readonly SealableValue[]
  | SealableObject

export interface SealableObject {
  readonly [key: string]: SealableValue | undefined
}

export type Callable = (...parameters: never[]) => void

export type SealableField<Value> = Value extends undefined ? Value : SealableShape<Value>

export type SealableShape<Value> = Value extends null | boolean | number | string
  ? Value
  : Value extends readonly (infer Item)[]
    ? readonly SealableShape<Item>[]
    : Value extends Callable | Date
      ? never
      : Value extends object
        ? { readonly [Key in keyof Value]: Key extends symbol ? never : SealableField<Value[Key]> }
        : never

export type Sealable<Value> = Value extends SealableShape<Value> ? Value : SealableShape<Value>

export type SealableEntry = readonly [key: string, value: SealableValue]

export type LacreEntry = readonly [key: string, value: LacreValue]

export interface ListRecognizer {
  isArray(value: SealableValue): value is readonly SealableValue[]
}

export interface PrototypeReader {
  getPrototypeOf(value: object): object | null
}

export enum MajorType {
  Unsigned = 0,
  Negative = 1,
  Bytes = 2,
  Text = 3,
  List = 4,
  Object = 5,
  Tag = 6,
}

export enum FixedByte {
  False = 0xf4,
  True = 0xf5,
  Null = 0xf6,
  Float = 0xfb,
}

export interface ArgumentForm {
  readonly info: number
  readonly length: number
  readonly minimum: number
}

export interface Head {
  readonly major: number
  readonly argument: number
}

export interface ContentWriter {
  bytes: Uint8Array<ArrayBuffer>
  length: number
}

export interface ContentReader {
  readonly bytes: Uint8Array
  offset: number
}

export interface EncodedField {
  readonly key: string
  readonly keyBytes: Uint8Array
  readonly value: SealableValue
}

export type Place = () => string
