import type { LacreError } from '#lacre/errors.js'
import type { LacreErrorName } from '#lacre/lacre.model.js'

export interface ErrorCase {
  readonly create: (options: ErrorOptions) => LacreError
  readonly name: `${LacreErrorName}`
  readonly message: string
}

export interface Fixtures {
  readonly errors: readonly ErrorCase[]
}
