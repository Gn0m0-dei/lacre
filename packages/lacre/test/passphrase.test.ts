import { describe, expect, it, vi } from 'vite-plus/test'
import { createLacre } from '#lacre/lacre.js'
import { deriveMainKey } from '#lacre/passphrase.js'
import { textOf } from './token.adapter.js'
import { NOT_TEXT, PASSPHRASE } from './token.fixtures.js'

const MISSING_MESSAGE =
  'lacre: the passphrase is missing or is not text; it must be text of at least 16 characters'

describe('the passphrase', () => {
  it('may be an environment variable, and is refused at once when that is not set', () => {
    vi.stubEnv('LACRE_PASSPHRASE', undefined)
    expect(() => createLacre({ passphrase: process.env.LACRE_PASSPHRASE })).toThrow(
      new TypeError(MISSING_MESSAGE),
    )
    vi.unstubAllEnvs()
  })

  it('cannot be left out, in the compiler and when it runs', () => {
    // @ts-expect-error the passphrase is a required key
    expect(() => createLacre({})).toThrow(new TypeError(MISSING_MESSAGE))
  })

  it.each(NOT_TEXT)('is refused by createLacre when it is $label', ({ script }) => {
    expect(() => createLacre({ passphrase: textOf(script) })).toThrow(
      new TypeError(MISSING_MESSAGE),
    )
  })

  it.each([
    { label: 'empty', passphrase: '' },
    { label: 'of 15 characters', passphrase: 'secret-15-chars' },
    { label: 'of 15 emojis, which are 30 UTF-16 units', passphrase: '🔑'.repeat(15) },
    { label: 'long, with a lone surrogate', passphrase: `${PASSPHRASE}\ud83d` },
  ])('is refused by createLacre when it is $label, without quoting it', ({ passphrase }) => {
    expect(() => createLacre({ passphrase })).toThrow(
      new RangeError(
        'lacre: the passphrase must be well-formed Unicode text of at least 16 characters',
      ),
    )
  })

  it.each(['a'.repeat(16), '🔑'.repeat(16), ' '.repeat(16), 'a'.repeat(100_000)])(
    'is accepted from 16 characters on',
    async (passphrase) => {
      const lacre = createLacre({ passphrase })
      expect(await lacre.open(await lacre.seal(1))).toEqual({ value: 1 })
    },
  )

  it('becomes a key that cannot be read back', async () => {
    expect(await deriveMainKey(PASSPHRASE)).toMatchObject({
      extractable: false,
      usages: ['deriveBits'],
    })
  })
})
