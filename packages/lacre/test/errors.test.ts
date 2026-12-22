import { describe, expect, it } from 'vite-plus/test'
import { ExpiredError, InvalidTokenError, LacreError, VersionError } from '#lacre/errors.js'

const cases = [
  { error: new InvalidTokenError(), name: 'InvalidTokenError', message: 'lacre: invalid token' },
  { error: new ExpiredError(new Date(0)), name: 'ExpiredError', message: 'lacre: token expired' },
  {
    error: new VersionError(),
    name: 'VersionError',
    message: 'lacre: unsupported token version',
  },
]

describe('the errors', () => {
  it.each(cases)('$name has its name, its message and the shared base', (errorCase) => {
    const { error, name, message } = errorCase
    expect(error).toBeInstanceOf(LacreError)
    expect(String(error)).toBe(`${name}: ${message}`)
  })
})
