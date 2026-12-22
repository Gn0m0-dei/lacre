import type { ContentVector } from './value.model.js'

export interface ScriptRealm<Value> {
  runInThisContext(script: string): Value
}

export interface PositiveVector extends ContentVector {
  readonly passphrase: string
  readonly purpose?: string
  readonly random: string
  readonly token: string
}

export interface NegativeVector {
  readonly name: string
  readonly passphrase: string
  readonly purpose?: string
  readonly now?: number
  readonly token: string
  readonly error: string
}

export interface VectorFile {
  readonly positive: readonly PositiveVector[]
  readonly negative: readonly NegativeVector[]
}

export interface WrongText {
  readonly label: string
  readonly script: string
}
