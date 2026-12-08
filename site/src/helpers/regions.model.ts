export interface OpenRegion {
  readonly id: string
  readonly line: number
  readonly lines: readonly string[]
}

export interface RegionScan {
  readonly open?: OpenRegion
  readonly segments: ReadonlyMap<string, readonly string[]>
}
