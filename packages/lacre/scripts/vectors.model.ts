import type { LacreErrorName, Mode } from '#lacre/index.js'

export enum VectorCodec {
  IdSet = 'idSet',
  Bytes = 'bytes',
}

export interface JsonReader<Value> {
  readonly parse: (text: string) => Value
}

export interface VectorBase {
  readonly name: string
  readonly mode: Mode
  readonly purpose: string
  readonly now: number
  readonly token: string
}

export interface IssuedVector extends VectorBase {
  readonly activeKeyId: number
  readonly expiresIn?: number
  readonly pad?: readonly number[]
  readonly nonce?: string
}

export interface IdSetVector extends IssuedVector {
  readonly codec: VectorCodec.IdSet
  readonly input: readonly number[]
}

export interface BytesVector extends IssuedVector {
  readonly codec: VectorCodec.Bytes
  readonly input: string
}

export type PositiveVector = IdSetVector | BytesVector

export type VectorInputField = keyof Pick<IdSetVector, 'codec' | 'input'>

export type VectorInput = Pick<IdSetVector, VectorInputField> | Pick<BytesVector, VectorInputField>

export type VectorErrorName = Exclude<
  LacreErrorName,
  LacreErrorName.Lacre | LacreErrorName.PaddingOverflow
>

export interface NegativeVector extends VectorBase {
  readonly codecs: readonly VectorCodec[]
  readonly clockTolerance?: number
  readonly error: VectorErrorName
}

export interface VectorFile {
  readonly version: 1
  readonly keys: Readonly<Record<string, string>>
  readonly positive: readonly PositiveVector[]
  readonly negative: readonly NegativeVector[]
}
