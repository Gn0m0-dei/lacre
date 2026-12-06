import type { ESTree } from 'vite-plus/lint/plugins'

export type LoopMessageId = 'indexFor' | 'forOfWithoutAwait' | 'forInBeyondOwnKeys'

export const loopMessageIds: LoopMessageId[] = [
  'indexFor',
  'forOfWithoutAwait',
  'forInBeyondOwnKeys',
]

export type LoopMessages = { readonly [MessageId in LoopMessageId]: string }

export type NodeType = ESTree.Node['type']

export type NodeCheck = (node: ESTree.Node) => boolean

export interface InvalidLoopCase {
  readonly name: string
  readonly code: string
  readonly messageId: LoopMessageId
}
