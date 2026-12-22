import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  generatePassphrase,
  mainKeyOf,
  passphraseProblems,
  pauseBeforeDeriving,
} from '#playground/passphrase.ts'
import { FormPlace } from '#playground/playground.model.ts'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('passphraseProblems', () => {
  it.each(['sixteen letters!', '🔑'.repeat(16)])('accepts "%s"', (passphrase) => {
    expect(passphraseProblems(passphrase)).toStrictEqual([])
  })

  it('asks for one when there is none', () => {
    expect(passphraseProblems('')).toStrictEqual([
      { place: FormPlace.Passphrase, message: 'Type the passphrase.' },
    ])
  })

  it('says how many characters a short one has, as a reader counts them', () => {
    expect(passphraseProblems('🔑'.repeat(15))).toStrictEqual([
      {
        place: FormPlace.Passphrase,
        message: 'The passphrase needs at least 16 characters, and this one has 15.',
      },
    ])
  })

  it('refuses half of a character', () => {
    expect(passphraseProblems(`${'a'.repeat(20)}\ud83d`)).toStrictEqual([
      {
        place: FormPlace.Passphrase,
        message:
          'The passphrase holds half of a character, such as a cut emoji. Delete it and type it again.',
      },
    ])
  })
})

describe('mainKeyOf', () => {
  it('runs the slow derivation once per passphrase', async () => {
    const deriveBits = vi.spyOn(crypto.subtle, 'deriveBits')

    await Promise.all([
      mainKeyOf('first passphrase of this test'),
      mainKeyOf('second passphrase of this test'),
      mainKeyOf('first passphrase of this test'),
    ])
    await mainKeyOf('second passphrase of this test')

    expect(deriveBits).toHaveBeenCalledTimes(2)
  })

  it('tries again after a derivation that failed', async () => {
    const passphrase = 'a passphrase that fails once'
    const failure = new Error('failed derivation')
    vi.spyOn(crypto.subtle, 'deriveBits').mockRejectedValueOnce(failure)

    await expect(mainKeyOf(passphrase)).rejects.toBe(failure)
    expect(pauseBeforeDeriving({ passphrase })).toBe(250)
    await expect(mainKeyOf(passphrase)).resolves.toBeInstanceOf(CryptoKey)
  })

  it('forgets the passphrase that has gone longest without use', async () => {
    const passphrases = Array.from({ length: 8 }, (_, index) => `a passphrase, number ${index}`)
    await Promise.all(passphrases.map(mainKeyOf))
    await mainKeyOf('a passphrase, number 0')
    await mainKeyOf('one passphrase too many')
    const deriveBits = vi.spyOn(crypto.subtle, 'deriveBits')

    await mainKeyOf('a passphrase, number 0')
    expect(deriveBits).not.toHaveBeenCalled()

    await mainKeyOf('a passphrase, number 1')
    expect(deriveBits).toHaveBeenCalledTimes(1)
  })
})

describe('pauseBeforeDeriving', () => {
  it('waits for the typing to stop only when there is a key to derive', async () => {
    const passphrase = 'a passphrase to wait for'

    expect(pauseBeforeDeriving({ passphrase })).toBe(250)
    await mainKeyOf(passphrase)
    expect(pauseBeforeDeriving({ passphrase })).toBe(0)
    expect(pauseBeforeDeriving({ passphrase: 'too short' })).toBe(0)
  })
})

describe('generatePassphrase', () => {
  const fillWith = (byteAt: (index: number) => number) =>
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((array) => {
      if (array instanceof Uint8Array) {
        array.set(Array.from(array, (_, index) => byteAt(index)))
      }
      return array
    })

  it('takes one byte of the secure generator for each character', () => {
    const random = fillWith((index) => index)

    expect(generatePassphrase()).toBe('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrst')
    expect(random).toHaveBeenCalledTimes(1)
  })

  it('has at least 256 bits: every character is one of 64, all equally likely', () => {
    const uses = new Map<string, number>()
    Array.from({ length: 256 }, (_, byte) => byte).forEach((byte) => {
      fillWith(() => byte)
      const [character = ''] = generatePassphrase()
      uses.set(character, (uses.get(character) ?? 0) + 1)
      vi.restoreAllMocks()
    })

    expect(uses.size).toBe(64)
    expect(new Set(uses.values())).toStrictEqual(new Set([4]))
    expect(generatePassphrase().length * Math.log2(uses.size)).toBeGreaterThanOrEqual(256)
  })

  it('mixes letters, digits and symbols that need no escape in a settings file', () => {
    const passphrases = Array.from({ length: 200 }, generatePassphrase)
    const characters = passphrases.join('')

    expect(characters).toMatch(/^[A-Za-z2-9\-_+=:@%]+$/)
    expect(characters).not.toMatch(/[IOl]/)
    expect(characters).toMatch(/[A-Z]/)
    expect(characters).toMatch(/[a-z]/)
    expect(characters).toMatch(/[2-9]/)
    expect(characters).toMatch(/[-_+=:@%]/)
    expect(passphrases.flatMap(passphraseProblems)).toStrictEqual([])
    expect(new Set(passphrases).size).toBe(200)
  })
})
