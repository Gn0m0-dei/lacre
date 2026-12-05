import { LACRE } from './lacre.config.js'
import { LacreErrorName } from './lacre.model.js'

export class LacreError extends Error {
  override name = LacreErrorName.Lacre
}

export class TamperedError extends LacreError {
  override name = LacreErrorName.Tampered
  constructor(options?: ErrorOptions) {
    super(LACRE.errorMessages.tampered, options)
  }
}

export class ExpiredError extends LacreError {
  override name = LacreErrorName.Expired
  constructor(options?: ErrorOptions) {
    super(LACRE.errorMessages.expired, options)
  }
}

export class UnknownKeyError extends LacreError {
  override name = LacreErrorName.UnknownKey
  constructor(options?: ErrorOptions) {
    super(LACRE.errorMessages.unknownKey, options)
  }
}

export class UnknownCodecError extends LacreError {
  override name = LacreErrorName.UnknownCodec
  constructor(options?: ErrorOptions) {
    super(LACRE.errorMessages.unknownCodec, options)
  }
}

export class VersionError extends LacreError {
  override name = LacreErrorName.Version
  constructor(options?: ErrorOptions) {
    super(LACRE.errorMessages.version, options)
  }
}

export class PaddingOverflowError extends LacreError {
  override name = LacreErrorName.PaddingOverflow
  constructor(options?: ErrorOptions) {
    super(LACRE.errorMessages.paddingOverflow, options)
  }
}
