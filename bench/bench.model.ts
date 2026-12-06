export interface Dataset {
  readonly count: number
  readonly catalog: number
}

export interface TableColumn<Row> {
  readonly header: string
  readonly cellOf: (row: Row) => string
}

export interface SizedTableColumn<Row> extends TableColumn<Row> {
  readonly width: number
}
