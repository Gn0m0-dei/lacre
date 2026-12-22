import { createLacre } from '@gn0m0-dei/lacre'
import { BENCH } from './bench.config.js'
import { SampleName, type TableColumn } from './bench.model.js'
import { SAMPLES } from './sample.utils.js'
import { toBase64Url } from './sizes.adapter.js'
import { SIZES } from './sizes.config.js'
import { type SampleSizes, SizeColumn, type Sizes } from './sizes.model.js'
import { formatNumber, formatTable } from './table.utils.js'

const lacre = createLacre({ passphrase: BENCH.passphrase })

const measureSample = async (name: SampleName) => {
  const value = SAMPLES[name]
  const json = JSON.stringify(value)
  const token = await lacre.seal(value)
  const sizes: Sizes = {
    [SizeColumn.JsonPercentEncoded]: encodeURIComponent(json).length,
    [SizeColumn.JsonBase64Url]: toBase64Url(json).length,
    [SizeColumn.Lacre]: token.length,
  }
  const measured: SampleSizes = { name, sizes }
  return measured
}

const nameColumn: TableColumn<SampleSizes> = {
  header: SIZES.valueHeader,
  cellOf: ({ name }) => name,
}

const sizeColumn = (sizeKey: SizeColumn) => {
  const column: TableColumn<SampleSizes> = {
    header: sizeKey,
    cellOf: ({ sizes }) => formatNumber(sizes[sizeKey], BENCH.integerFormat),
  }
  return column
}

const sizeTable = (rows: readonly SampleSizes[]) =>
  formatTable([nameColumn, ...Object.values(SizeColumn).map(sizeColumn)], rows)

const withSizeTable = (page: string, sizeTableText: string) => {
  const { startMarker, endMarker, missingMarkers } = SIZES.page
  const start = page.indexOf(startMarker)
  const end = page.indexOf(endMarker)
  const hasMarkers = start !== -1 && end > start
  if (!hasMarkers) {
    throw new Error(missingMarkers)
  }
  return [page.slice(0, start + startMarker.length), sizeTableText, page.slice(end)].join(
    BENCH.paragraphBreak,
  )
}

export const pageWithMeasuredSizes = async (page: string) => {
  const rows = await Promise.all(Object.values(SampleName).map(measureSample))
  return withSizeTable(page, sizeTable(rows))
}
