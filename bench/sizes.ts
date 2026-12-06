import { encode, idSet, Mode } from 'lacre'
import { BENCH } from './bench.config.js'
import type { Dataset, TableColumn } from './bench.model.js'
import { demoKeys } from './keys.utils.js'
import { sampleIds } from './sample.utils.js'
import {
  compressToUriComponent,
  gzip,
  readReadme,
  sqidsId,
  toBase64Url,
  utf8Bytes,
  writeReadme,
} from './sizes.adapter.js'
import { SIZES } from './sizes.config.js'
import { type DatasetSizes, SizeColumn, type Sizes } from './sizes.model.js'
import { datasetLabel, formatNumber, formatTable } from './table.utils.js'

const minimumLength = ({ count, catalog }: Dataset) => {
  const bits = Array.from({ length: count }, (_, index) =>
    Math.log2((catalog - index) / (count - index)),
  ).reduce((sum, term) => sum + term, 0)
  return Math.ceil(bits / SIZES.bitsPerTokenCharacter)
}

const lacreLength = async (ids: readonly number[], mode: Mode) => {
  const token = await encode(ids, { codec: idSet, mode, keys: demoKeys(), purpose: BENCH.purpose })
  return token.length
}

const measureDataset = async (dataset: Dataset) => {
  const ids = sampleIds(dataset)
  const json = JSON.stringify(ids)
  const sizes: Sizes = {
    [SizeColumn.CommaList]: ids.join(SIZES.listSeparator).length,
    [SizeColumn.JsonBase64Url]: toBase64Url(utf8Bytes(json)).length,
    [SizeColumn.GzipBase64Url]: toBase64Url(gzip(utf8Bytes(json))).length,
    [SizeColumn.LzString]: compressToUriComponent(json).length,
    [SizeColumn.Sqids]: sqidsId(ids).length,
    [SizeColumn.LacreSign]: await lacreLength(ids, Mode.Sign),
    [SizeColumn.LacreSeal]: await lacreLength(ids, Mode.Seal),
    [SizeColumn.Minimum]: minimumLength(dataset),
  }
  const measured: DatasetSizes = { dataset, sizes }
  return measured
}

const datasetColumn = () => {
  const column: TableColumn<DatasetSizes> = {
    header: SIZES.datasetHeader,
    cellOf: ({ dataset }) => datasetLabel(dataset),
  }
  return column
}

const sizeColumn = (sizeKey: SizeColumn) => {
  const column: TableColumn<DatasetSizes> = {
    header: sizeKey,
    cellOf: ({ sizes }) => formatNumber(sizes[sizeKey], BENCH.integerFormat),
  }
  return column
}

const sizeTable = (rows: readonly DatasetSizes[]) =>
  formatTable([datasetColumn(), ...Object.values(SizeColumn).map(sizeColumn)], rows)

const withSizeTable = (readme: string, sizeTableText: string) => {
  const { startMarker, endMarker, missingMarkers } = SIZES.readme
  const start = readme.indexOf(startMarker)
  const end = readme.indexOf(endMarker)
  const hasMarkers = start !== -1 && end > start
  if (!hasMarkers) {
    throw new Error(missingMarkers)
  }
  return [readme.slice(0, start + startMarker.length), sizeTableText, readme.slice(end)].join(
    BENCH.paragraphBreak,
  )
}

const rows = await Promise.all(BENCH.datasets.map(measureDataset))
writeReadme(withSizeTable(readReadme(), sizeTable(rows)))
