import type { Dataset } from './bench.model.js'

export enum SizeColumn {
  CommaList = 'Comma list',
  JsonBase64Url = 'JSON + base64url',
  GzipBase64Url = 'gzip + base64url',
  LzString = 'lz-string',
  Sqids = 'Sqids (obfuscation only)',
  LacreSign = 'lacre sign',
  LacreSeal = 'lacre seal',
  Minimum = 'Theoretical minimum',
}

export type Sizes = Readonly<Record<SizeColumn, number>>

export interface DatasetSizes {
  readonly dataset: Dataset
  readonly sizes: Sizes
}
