import { isUint8Array } from 'node:util/types'
import { describe, expect, it } from 'vite-plus/test'
import { VectorSource } from './fixtures.model.js'
import { toHex } from './hex.utils.js'
import { FIXTURES } from './lacre.fixtures.js'
import { foreignBytes } from './realm.adapter.js'

const { foreignPayloadScript, payloadHex } = FIXTURES.envelope

describe('realm adapter', () => {
  it(`builds bytes that are not instances of this realm's ${Uint8Array.name}`, () => {
    expect(foreignBytes(foreignPayloadScript)).not.toBeInstanceOf(Uint8Array)
  })

  it(`builds a built-in ${Uint8Array.name}, as the realm-independent brand check of node:util reports`, () => {
    expect(isUint8Array(foreignBytes(foreignPayloadScript))).toBe(true)
  })

  it(`builds the payload bytes the script lists (${VectorSource.PayloadCodecsSpec})`, () => {
    expect(toHex(foreignBytes(foreignPayloadScript))).toBe(payloadHex)
  })
})
