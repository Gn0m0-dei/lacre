export enum FilterStatus {
  Active = 'active',
  Pending = 'pending',
}

export interface PriceRange {
  min?: number
  max?: number
}

export interface Filters {
  status: FilterStatus[]
  price?: PriceRange
  search?: string | null
  page: number
}

export type SavedView = {
  readonly name: string
  readonly filters?: Filters
  readonly tags: [string, number]
}

export interface Category {
  name: string
  parent?: Category
  children: Category[]
}

export interface DateRange {
  from: Date
}

export interface WithDate {
  page: number
  range: DateRange[]
}

export interface WithOptionalDate {
  from?: Date
}

export interface WithFunction {
  page: number
  run?: () => number
}

export interface WithBigint {
  id: bigint
}

export interface WithMap {
  counts: Map<string, number>
}

export interface Report {
  page: number
  print(): string
}

export const hiddenKey: unique symbol = Symbol('hidden')

export interface WithSymbolKey {
  page: number
  [hiddenKey]: number
}
