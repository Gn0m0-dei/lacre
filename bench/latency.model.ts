export enum LatencyOperation {
  Prepare = 'create the object and derive its key',
  SealGrid = 'seal the filters of a grid',
  OpenGrid = 'open the filters of a grid',
  SealUuids = 'seal 50 UUIDs',
  OpenUuids = 'open 50 UUIDs',
}

export type Action = () => Promise<void>

export interface TimedOperation {
  readonly action: Action
  readonly warmupRuns: number
  readonly measuredRuns: number
}

export type TimedOperations = Readonly<Record<LatencyOperation, TimedOperation>>

export interface LatencyResult {
  readonly operation: LatencyOperation
  readonly microseconds: number
}
