import type { LacreValue } from '#repo/packages/lacre/src/lacre.model.ts'
import type {
  DecodeForm,
  EncodeForm,
  ExpiryForm,
  FormPlace,
  FormProblem,
  TokenPart,
  ValueField,
} from '#playground/playground.model.ts'

export interface NamedVector {
  readonly name: string
}

export interface PositiveVector extends NamedVector {
  readonly passphrase: string
  readonly purpose?: string
  readonly value: LacreValue
  readonly expiresAt?: number
  readonly token: string
}

export interface NegativeVector extends NamedVector {
  readonly passphrase: string
  readonly purpose?: string
  readonly token: string
}

export interface VectorFile {
  readonly positive: readonly PositiveVector[]
  readonly negative: readonly NegativeVector[]
}

export interface FieldCase {
  readonly title: string
  readonly field: ValueField
  readonly value: LacreValue
}

export interface FieldProblemCase {
  readonly title: string
  readonly fields: readonly ValueField[]
  readonly problem: FormProblem
}

export interface JsonProblemCase {
  readonly title: string
  readonly json: string
  readonly message: string
}

export interface MisfitCase {
  readonly title: string
  readonly value: LacreValue
  readonly misfits: readonly string[]
}

export interface KindCase {
  readonly title: string
  readonly from: ValueField
  readonly to: ValueField
}

export interface ExpiryCase {
  readonly title: string
  readonly expiry: ExpiryForm
  readonly expiresAt: Date
}

export interface EncodeProblemCase {
  readonly title: string
  readonly change: Partial<EncodeForm>
  readonly place: FormPlace
  readonly message: string
}

export interface DecodeProblemCase {
  readonly title: string
  readonly change: Partial<DecodeForm>
  readonly place: FormPlace
  readonly message: string
}

export interface PastedCase {
  readonly title: string
  readonly text: string
}

export interface WrappingCase {
  readonly title: string
  readonly wrap: (token: string) => string
}

export interface PartsCase {
  readonly title: string
  readonly token: string
  readonly parts: readonly TokenPart[]
}
