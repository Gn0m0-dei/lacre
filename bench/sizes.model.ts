import type { SampleName } from './bench.model.js'

export enum SizeColumn {
  JsonPercentEncoded = 'JSON, percent-encoded',
  JsonBase64Url = 'JSON, in base64url',
  Lacre = 'lacre token',
}

export type Sizes = Readonly<Record<SizeColumn, number>>

export interface SampleSizes {
  readonly name: SampleName
  readonly sizes: Sizes
}
