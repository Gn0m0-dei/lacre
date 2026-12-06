import type { LoopMessages, NodeType } from './lint.model.ts'

const loopMessages: LoopMessages = {
  indexFor:
    'Use an array method instead of an index for loop: map, filter, find, some or flatMap, and Array.from({ length }, ...) to repeat.',
  forOfWithoutAwait:
    'Use an array method instead of for...of: map, filter, find, some, flatMap or forEach. A for...of stays only to await steps in sequence.',
  forInBeyondOwnKeys:
    'Walk an object with Object.entries or Object.keys instead of for...in. A for...in stays only to collect the own keys of a record, as its sole statement: if (Object.hasOwn(record, key)) { keys.push(key) }, with no else.',
}

const functionTypes: NodeType[] = [
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]

export const LINT = Object.freeze({
  pluginName: 'lacre',
  ruleNames: Object.freeze({ expressionsNotLoops: 'expressions-not-loops' }),
  loopMessages: Object.freeze(loopMessages),
  ownKeyGuard: Object.freeze({ object: 'Object', method: 'hasOwn' }),
  keyCollector: Object.freeze({ method: 'push' }),
  awaitUsing: 'await using',
  nodeTypes: Object.freeze({
    block: 'BlockStatement',
    ifStatement: 'IfStatement',
    expressionStatement: 'ExpressionStatement',
    call: 'CallExpression',
    member: 'MemberExpression',
    identifier: 'Identifier',
    variables: 'VariableDeclaration',
    forOf: 'ForOfStatement',
  }),
  functionTypes: Object.freeze(functionTypes),
})
