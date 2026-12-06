import { BENCH } from './bench.config.js'
import type { Dataset, SizedTableColumn, TableColumn } from './bench.model.js'

const { table } = BENCH

export const formatNumber = (value: number, options: Intl.NumberFormatOptions) =>
  value.toLocaleString(BENCH.numberLocale, options)

export const datasetLabel = ({ count, catalog }: Dataset) =>
  `${formatNumber(count, BENCH.integerFormat)}${table.datasetSeparator}${formatNumber(catalog, BENCH.integerFormat)}`

const sizedColumn = <Row>(column: TableColumn<Row>, rows: readonly Row[]) => {
  const sized: SizedTableColumn<Row> = {
    ...column,
    width: Math.max(
      table.minimumDelimiterLength,
      column.header.length,
      ...rows.map((row) => column.cellOf(row).length),
    ),
  }
  return sized
}

const tableRow = (cells: readonly string[]) =>
  `${table.rowStart}${cells.join(table.cellSeparator)}${table.rowEnd}`

export const formatTable = <Row>(columns: readonly TableColumn<Row>[], rows: readonly Row[]) => {
  const sizedColumns = columns.map((column) => sizedColumn(column, rows))
  return [
    tableRow(sizedColumns.map(({ header, width }) => header.padEnd(width))),
    tableRow(sizedColumns.map(({ width }) => table.delimiter.repeat(width))),
    ...rows.map((row) =>
      tableRow(sizedColumns.map(({ cellOf, width }) => cellOf(row).padEnd(width))),
    ),
  ].join(BENCH.lineBreak)
}
