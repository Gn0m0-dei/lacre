import { describe, expect, it } from 'vite-plus/test'
import { FIXTURES } from './lacre.fixtures.js'

const { source, runtimeExports } = FIXTURES.publicApi

const sortedRuntimeExports = async () => Object.keys(await import('#lacre/index.js')).toSorted()

describe('the package entry', () => {
  it(`exports exactly the runtime values of the public API (${source})`, async () => {
    expect(await sortedRuntimeExports()).toEqual(runtimeExports)
  })
})
