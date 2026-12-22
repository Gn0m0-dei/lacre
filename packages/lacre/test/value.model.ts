import type { LacreValue, SealableValue } from '#lacre/lacre.model.js'

export interface JsonReader<Value> {
  parse(text: string): Value
}

export interface ContentVector {
  readonly name: string
  readonly value: LacreValue
  readonly expiresAt?: number
  readonly content: string
}

export interface ContentVectorFile {
  readonly positive: readonly ContentVector[]
}

export interface ValueRealm {
  runInThisContext(script: string): SealableValue
  runInNewContext(script: string): SealableValue
}

export interface KnownEncoding {
  readonly label: string
  readonly value: SealableValue
  readonly hex: string
}

export interface LongEncoding {
  readonly label: string
  readonly value: SealableValue
  readonly head: string
  readonly length: number
}

export interface RefusedValue {
  readonly label: string
  readonly script: string
  readonly message: string
}

export interface MalformedContent {
  readonly label: string
  readonly hex: string
}

export interface ByteChange {
  readonly value: SealableValue
  readonly position: number
  readonly byte: number
}
