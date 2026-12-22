import { LACRE } from './lacre.config.js'
import { LacreErrorName } from './lacre.model.js'

export class LacreError extends Error {
  override name = LacreErrorName.Lacre
}

export class InvalidTokenError extends LacreError {
  override name = LacreErrorName.InvalidToken
  constructor() {
    super(LACRE.errorMessages.invalidToken)
  }
}

export class ExpiredError extends LacreError {
  override name = LacreErrorName.Expired
  readonly expiresAt: Date
  constructor(expiresAt: Date) {
    super(LACRE.errorMessages.expired)
    this.expiresAt = expiresAt
  }
}

export class VersionError extends LacreError {
  override name = LacreErrorName.Version
  constructor() {
    super(LACRE.errorMessages.version)
  }
}
