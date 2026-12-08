export interface ExampleLink {
  readonly prefix: string
  readonly token: string
}

export interface HeroCover {
  readonly link: ExampleLink
  readonly pageTitleId: string
  readonly primitives: string
}
