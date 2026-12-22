import { RuleTester } from 'vite-plus/lint/plugins-dev'
import { describe, expect, it } from 'vite-plus/test'
import { expressionsNotLoops } from './expressions-not-loops.rule.ts'
import { LINT } from './lint.config.ts'
import { type InvalidLoopCase, loopMessageIds } from './lint.model.ts'

RuleTester.describe = describe
RuleTester.it = it

const toInvalidTestCase = ({ name, code, messageId }: InvalidLoopCase) => {
  const testCase: RuleTester.InvalidTestCase = { name, code, errors: [{ messageId }] }
  return testCase
}

const valid: RuleTester.ValidTestCase[] = [
  {
    name: 'a for await',
    code: 'async function read(stream) { for await (const chunk of stream) { handle(chunk) } }',
  },
  {
    name: 'a for...of that awaits each step in sequence',
    code: 'async function run(steps) { for (const step of steps) { await step() } }',
  },
  {
    name: 'a for...of whose await sits in an inner for...of of the same function',
    code: 'async function run(rows) { for (const row of rows) { for (const cell of row) { await save(cell) } } }',
  },
  {
    name: 'a for...of whose body holds a for await',
    code: 'async function run(streams) { for (const stream of streams) { for await (const chunk of stream) { handle(chunk) } } }',
  },
  {
    name: 'a for...of whose body holds an await using declaration',
    code: 'async function run(paths) { for (const path of paths) { await using file = open(path); handle(file) } }',
  },
  {
    name: 'a for...of whose own declaration is await using',
    code: 'async function run(files) { for (await using file of files) { handle(file) } }',
  },
  {
    name: 'a module-level for...of with top-level await',
    code: 'for (const mode of modes) { await check(mode) }',
    languageOptions: { sourceType: 'module' },
  },
  {
    name: 'a for...in collecting own keys behind Object.hasOwn',
    code: 'function keysOf(record) { const keys = []; for (const key in record) { if (Object.hasOwn(record, key)) { keys.push(key) } } return keys }',
  },
  {
    name: 'a for...in collecting own keys into an assigned variable',
    code: 'function keysOf(record) { const keys = []; let key; for (key in record) { if (Object.hasOwn(record, key)) { keys.push(key) } } return keys }',
  },
  {
    name: 'a generic for...in collecting own keys of a typed record',
    code: 'const ownNames = <Entry>(record: NamedRecord<Entry>) => { const names: EntryName<Entry>[] = []; for (const name in record) { if (Object.hasOwn(record, name)) { names.push(name) } } return names }',
  },
  { name: 'forEach', code: 'items.forEach((item) => { handle(item) })' },
  { name: 'map', code: 'const doubled = items.map((item) => item * 2)' },
  { name: 'a while', code: 'while (queue.length) { handle(queue.shift()) }' },
]

const invalidCases: InvalidLoopCase[] = [
  {
    name: 'an index for',
    code: 'for (let index = 0; index < items.length; index += 1) { handle(items[index]) }',
    messageId: 'indexFor',
  },
  {
    name: 'an index for that awaits',
    code: 'async function run(runs) { for (let run = 0; run < runs; run += 1) { await step() } }',
    messageId: 'indexFor',
  },
  {
    name: 'a for...in with no guard',
    code: 'for (const key in record) { use(key) }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in guarded on another object',
    code: 'for (const key in record) { if (Object.hasOwn(other, key)) { keys.push(key) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in guarded on another key',
    code: 'for (const key in record) { if (Object.hasOwn(record, other)) { keys.push(key) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in with a statement after the guard',
    code: 'for (const key in record) { if (Object.hasOwn(record, key)) { keys.push(key) } count += 1 }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in whose guard has an else',
    code: 'for (const key in record) { if (Object.hasOwn(record, key)) { keys.push(key) } else { skip(key) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in whose guard is not in a block',
    code: 'for (const key in record) if (Object.hasOwn(record, key)) { keys.push(key) }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in over a member expression',
    code: 'for (const key in this.record) { if (Object.hasOwn(this.record, key)) { keys.push(key) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in guarded by a computed hasOwn',
    code: 'for (const key in record) { if (Object[hasOwn](record, key)) { keys.push(key) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in guarded by another method',
    code: 'for (const key in record) { if (Object.hasOwnProperty(record, key)) { keys.push(key) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in whose guard sums',
    code: 'for (const key in record) { if (Object.hasOwn(record, key)) { total += record[key] } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in whose guard runs a side effect',
    code: 'for (const key in record) { if (Object.hasOwn(record, key)) { use(key) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in whose guard pushes something other than the key',
    code: 'for (const key in record) { if (Object.hasOwn(record, key)) { names.push(record[key]) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in whose guard pushes the key and then does more',
    code: 'for (const key in record) { if (Object.hasOwn(record, key)) { keys.push(key); count += 1 } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in whose guard groups the keys',
    code: 'for (const key in record) { if (Object.hasOwn(record, key)) { (groups[record[key]] ??= []).push(key) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in whose guard pushes the key with another argument',
    code: 'for (const key in record) { if (Object.hasOwn(record, key)) { keys.push(key, key) } }',
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...in whose guard pushes through a computed member',
    code: "for (const key in record) { if (Object.hasOwn(record, key)) { keys['push'](key) } }",
    messageId: 'forInBeyondOwnKeys',
  },
  {
    name: 'a for...of that pushes',
    code: 'const doubled = []; for (const item of items) { doubled.push(item * 2) }',
    messageId: 'forOfWithoutAwait',
  },
  {
    name: 'a for...of whose only await is inside a nested function',
    code: 'async function run(steps) { const pending = []; for (const step of steps) { pending.push(async () => { await step() }) } return pending }',
    messageId: 'forOfWithoutAwait',
  },
  {
    name: 'a for...of whose only await is in the iterated expression',
    code: 'async function run(load) { for (const item of await load()) { handle(item) } }',
    messageId: 'forOfWithoutAwait',
  },
  {
    name: 'a for...of without await inside one that awaits',
    code: 'async function run(rows) { for (const row of rows) { await save(row); for (const cell of row) { handle(cell) } } }',
    messageId: 'forOfWithoutAwait',
  },
]

new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } }).run(
  LINT.ruleNames.expressionsNotLoops,
  expressionsNotLoops,
  { valid, invalid: invalidCases.map(toInvalidTestCase) },
)

describe('the expressions-not-loops cases', () => {
  it.each(loopMessageIds)('include an invalid case reported as %s', (messageId) => {
    expect(invalidCases.map((invalidCase) => invalidCase.messageId)).toContain(messageId)
  })
})
