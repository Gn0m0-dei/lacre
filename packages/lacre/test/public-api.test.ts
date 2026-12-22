import { describe, expect, it } from 'vite-plus/test'

describe('the package entry', () => {
  it('exports createLacre and the four errors, and nothing else', async () => {
    expect(Object.keys(await import('#lacre/index.js')).toSorted()).toEqual([
      'ExpiredError',
      'InvalidTokenError',
      'LacreError',
      'VersionError',
      'createLacre',
    ])
  })
})
