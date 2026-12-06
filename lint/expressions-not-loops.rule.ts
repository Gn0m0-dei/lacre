import { defineRule, type ESTree } from 'vite-plus/lint/plugins'
import { LINT } from './lint.config.ts'
import type { LoopMessageId, NodeCheck } from './lint.model.ts'

const { nodeTypes, ownKeyGuard, keyCollector } = LINT

const isIdentifier = (node: ESTree.Node) => node.type === nodeTypes.identifier

const isIdentifierNamed = (node: ESTree.Node, name: string) =>
  node.type === nodeTypes.identifier && node.name === name

const isGuardObject = (node: ESTree.Node) => isIdentifierNamed(node, ownKeyGuard.object)

const argumentsOfMethodCall = (
  expression: ESTree.Expression,
  isReceiver: NodeCheck,
  method: string,
) =>
  expression.type === nodeTypes.call &&
  expression.callee.type === nodeTypes.member &&
  !expression.callee.computed &&
  isReceiver(expression.callee.object) &&
  isIdentifierNamed(expression.callee.property, method)
    ? expression.arguments
    : []

const holdsOnly = (statement: ESTree.Statement, isExpected: NodeCheck) =>
  statement.type === nodeTypes.block &&
  statement.body.length === 1 &&
  statement.body.every(isExpected)

const declaresLoopVariable = (left: ESTree.ForStatementLeft, name: string) =>
  left.type === nodeTypes.variables
    ? left.declarations.some(({ id }) => isIdentifierNamed(id, name))
    : isIdentifierNamed(left, name)

const isLoopVariable = (argument: ESTree.Argument, loop: ESTree.ForInStatement) =>
  argument.type === nodeTypes.identifier && declaresLoopVariable(loop.left, argument.name)

const isLoopRecord = (argument: ESTree.Argument, loop: ESTree.ForInStatement) =>
  loop.right.type === nodeTypes.identifier && isIdentifierNamed(argument, loop.right.name)

const isOwnKeyGuard = (test: ESTree.Expression, loop: ESTree.ForInStatement) => {
  const [record, key] = argumentsOfMethodCall(test, isGuardObject, ownKeyGuard.method)
  return record != null && key != null && isLoopRecord(record, loop) && isLoopVariable(key, loop)
}

const isKeyPush = (statement: ESTree.Node, loop: ESTree.ForInStatement) => {
  if (statement.type !== nodeTypes.expressionStatement) {
    return false
  }
  const [key, ...extra] = argumentsOfMethodCall(
    statement.expression,
    isIdentifier,
    keyCollector.method,
  )
  return key != null && !extra.length && isLoopVariable(key, loop)
}

const isOwnKeyCollection = (statement: ESTree.Node, loop: ESTree.ForInStatement) =>
  statement.type === nodeTypes.ifStatement &&
  statement.alternate == null &&
  isOwnKeyGuard(statement.test, loop) &&
  holdsOnly(statement.consequent, (inner) => isKeyPush(inner, loop))

const collectsOwnKeys = (loop: ESTree.ForInStatement) =>
  holdsOnly(loop.body, (statement) => isOwnKeyCollection(statement, loop))

const declaresAwaitUsing = (left: ESTree.ForStatementLeft) =>
  left.type === nodeTypes.variables && left.kind === LINT.awaitUsing

const awaitsEachStep = (loop: ESTree.ForOfStatement) => loop.await || declaresAwaitUsing(loop.left)

const isFunction = (node: ESTree.Node) => LINT.functionTypes.includes(node.type)

const loopsAwaitingAt = (node: ESTree.Node): ESTree.ForOfStatement[] => {
  const { parent } = node
  if (parent == null || isFunction(parent)) {
    return []
  }
  const outerLoops = loopsAwaitingAt(parent)
  return parent.type === nodeTypes.forOf && parent.body === node
    ? [parent, ...outerLoops]
    : outerLoops
}

export const expressionsNotLoops = defineRule({
  meta: { messages: LINT.loopMessages },
  create: (context) => {
    const awaitingLoops = new Set<ESTree.ForOfStatement>()
    const markAwaitingLoops = (node: ESTree.Node) => {
      loopsAwaitingAt(node).forEach((loop) => {
        awaitingLoops.add(loop)
      })
    }
    const report = (node: ESTree.Node, messageId: LoopMessageId) => {
      context.report({ node, messageId })
    }
    return {
      ForStatement: (node) => {
        report(node, 'indexFor')
      },
      ForInStatement: (node) => {
        if (!collectsOwnKeys(node)) {
          report(node, 'forInBeyondOwnKeys')
        }
      },
      AwaitExpression: markAwaitingLoops,
      VariableDeclaration: (node) => {
        if (declaresAwaitUsing(node)) {
          markAwaitingLoops(node)
        }
      },
      ForOfStatement: (node) => {
        if (node.await) {
          markAwaitingLoops(node)
        }
      },
      'ForOfStatement:exit': (node) => {
        const isAwaitingSteps = awaitsEachStep(node) || awaitingLoops.has(node)
        if (!isAwaitingSteps) {
          report(node, 'forOfWithoutAwait')
        }
      },
    }
  },
})
