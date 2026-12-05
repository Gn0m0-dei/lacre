import { describe, expect, it } from 'vite-plus/test'
import { LacreError } from '#lacre/errors.js'
import type { ErrorCase } from './fixtures.model.js'
import { FIXTURES } from './lacre.fixtures.js'

const cause = new RangeError('bad varint')

const createWithCause = ({ create }: ErrorCase) => create({ cause })

describe('lacre errors', () => {
  it.each(FIXTURES.errors)('$name is a LacreError', (errorCase) => {
    expect(createWithCause(errorCase)).toBeInstanceOf(LacreError)
  })

  it.each(FIXTURES.errors)('$name is an Error', (errorCase) => {
    expect(createWithCause(errorCase)).toBeInstanceOf(Error)
  })

  it.each(FIXTURES.errors)('$name has its fixed name', (errorCase) => {
    expect(createWithCause(errorCase).name).toBe(errorCase.name)
  })

  it.each(FIXTURES.errors)('$name has its fixed message', (errorCase) => {
    expect(createWithCause(errorCase).message).toBe(errorCase.message)
  })

  it.each(FIXTURES.errors)('$name keeps its cause', (errorCase) => {
    expect(createWithCause(errorCase).cause).toBe(cause)
  })
})
