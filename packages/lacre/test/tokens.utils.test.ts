import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vite-plus/test'
import { toHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import { tokenBytes } from './tokens.utils.js'

const { source, tokenText, tokenHex, alterations, reference } = FIXTURES.tokens

const textOf = (hex: string) =>
  Buffer.from(hex, reference.hexEncoding).toString(reference.textEncoding)

describe('token helpers', () => {
  it(`reads the bytes of the sign known token (${source})`, () => {
    expect(toHex(tokenBytes(tokenText))).toBe(tokenHex)
  })

  it('reads the bytes of the sign known token as Buffer decodes its base64url', () => {
    expect(toHex(tokenBytes(tokenText))).toBe(
      Buffer.from(tokenText, reference.textEncoding).toString(reference.hexEncoding),
    )
  })

  it.each(alterations)(
    'gives the token of the bytes computed by hand after $label, as Buffer encodes them ($source)',
    ({ alter, hex }) => {
      expect(alter(tokenText)).toBe(textOf(hex))
    },
  )
})
