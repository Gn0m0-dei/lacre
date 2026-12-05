import { describe, expect, it } from 'vite-plus/test'
import { LacreError } from '#lacre/errors.js'
import { FIXTURES } from './lacre.fixtures.js'

describe('lacre errors', () => {
  it.each(FIXTURES.errors)(
    '$name is a LacreError with a fixed message that keeps its cause',
    ({ create, name, message }) => {
      const cause = new RangeError('bad varint')
      const error = create({ cause })
      expect(error).toBeInstanceOf(LacreError)
      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe(name)
      expect(error.message).toBe(message)
      expect(error.cause).toBe(cause)
    },
  )
})
