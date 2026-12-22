import type { SealableValue } from '@gn0m0-dei/lacre'

export enum SampleName {
  Grid = 'The filters of a grid',
  FewUuids = 'A list of 10 UUIDs',
  ManyUuids = 'A list of 50 UUIDs',
  FewIds = 'A list of 10 integers',
  ManyIds = 'A list of 50 integers',
}

export type Samples = Readonly<Record<SampleName, SealableValue>>

export interface TableColumn<Row> {
  readonly header: string
  readonly cellOf: (row: Row) => string
}

export interface SizedTableColumn<Row> extends TableColumn<Row> {
  readonly width: number
}
