import { describe, expect, it } from 'vite-plus/test'
import type { LacreValue, Sealable, SealableValue } from '#lacre/index.js'
import { lacreOf } from './token.adapter.js'
import { PASSPHRASE } from './token.fixtures.js'
import {
  type Category,
  type Filters,
  FilterStatus,
  hiddenKey,
  type Report,
  type SavedView,
  type WithBigint,
  type WithDate,
  type WithFunction,
  type WithMap,
  type WithOptionalDate,
  type WithSymbolKey,
} from './sealable.model.js'

const lacre = lacreOf(PASSPHRASE)

const filters: Filters = { status: [FilterStatus.Active], price: { min: 20 }, page: 3 }

const passOn = <Value>(value: Sealable<Value>) => lacre.seal(value)

const passOnAny = (value: SealableValue) => lacre.seal(value)

const reopened = async (token: Promise<string>) => (await lacre.open(await token)).value

describe('seal accepts, with no cast', () => {
  it('an interface with optional fields, nested ones and enums', async () => {
    expect(await reopened(lacre.seal(filters))).toEqual(filters)
  })

  it('a type alias, a list of interfaces and an interface that holds itself', async () => {
    const view: SavedView = { name: 'mine', filters, tags: ['a', 1] }
    const category: Category = { name: 'all', children: [{ name: 'lamps', children: [] }] }
    expect(await reopened(lacre.seal(view))).toEqual(view)
    expect(await reopened(lacre.seal([filters, filters]))).toEqual([filters, filters])
    expect(await reopened(lacre.seal(category))).toEqual(category)
  })

  it('a literal with a field left undefined', async () => {
    expect(await reopened(lacre.seal({ search: undefined, page: 1 }))).toEqual({ page: 1 })
  })

  it('a value that open returned, and a value passed on by a function', async () => {
    const value: LacreValue = await reopened(passOn(filters))
    expect(await reopened(lacre.seal(value))).toEqual(filters)
    expect(await reopened(passOnAny(value))).toEqual(filters)
  })
})

describe('seal refuses, in the compiler and when it runs,', () => {
  it('a date', async () => {
    const holder: WithDate = { page: 1, range: [{ from: new Date(0) }] }
    const optional: WithOptionalDate = { from: new Date(0) }
    // @ts-expect-error a Date is not a value
    await expect(lacre.seal(holder)).rejects.toThrow('the value at range[0].from')
    // @ts-expect-error a Date is not a value
    await expect(lacre.seal(optional)).rejects.toThrow('the value at from')
    // @ts-expect-error a Date is not a value
    await expect(lacre.seal(new Date(0))).rejects.toThrow(TypeError)
  })

  it('a function', async () => {
    const holder: WithFunction = { page: 1, run: () => 1 }
    // @ts-expect-error a function is not a value
    await expect(lacre.seal(holder)).rejects.toThrow('the value at run')
    // @ts-expect-error a function is not a value
    await expect(lacre.seal(() => 1)).rejects.toThrow(TypeError)
  })

  it('a bigint', async () => {
    const holder: WithBigint = { id: 1n }
    // @ts-expect-error a bigint is not a value
    await expect(lacre.seal(holder)).rejects.toThrow('the value at id')
    // @ts-expect-error a bigint is not a value
    await expect(lacre.seal(1n)).rejects.toThrow(TypeError)
  })

  it('a map, a set and bytes', async () => {
    const holder: WithMap = { counts: new Map([['a', 1]]) }
    // @ts-expect-error a Map is not a value
    await expect(lacre.seal(holder)).rejects.toThrow('the value at counts')
    // @ts-expect-error a Set is not a value
    await expect(lacre.seal(new Set([1]))).rejects.toThrow(TypeError)
    // @ts-expect-error bytes are not a value
    await expect(lacre.seal(new Uint8Array(2))).rejects.toThrow(TypeError)
  })

  it('undefined alone, and in a list', async () => {
    // @ts-expect-error undefined is not a value
    await expect(lacre.seal(undefined)).rejects.toThrow(TypeError)
    // @ts-expect-error undefined is not a value of a list
    await expect(lacre.seal([1, undefined])).rejects.toThrow('the value at [1]')
  })

  it('a symbol key', async () => {
    const holder: WithSymbolKey = { page: 1, [hiddenKey]: 2 }
    // @ts-expect-error a symbol is not a key of a value
    await expect(lacre.seal(holder)).rejects.toThrow('has a key that is not text')
  })

  it('an interface with a method', async () => {
    const report: Report = { page: 1, print: () => 'page' }
    // @ts-expect-error a method is not a value
    await expect(lacre.seal(report)).rejects.toThrow('the value at print')
  })
})
