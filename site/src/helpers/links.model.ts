export enum LinkProblem {
  MissingAnchor = 'missing anchor',
  MissingBase = 'missing base',
  MissingPage = 'missing page',
}

export interface BrokenLink {
  readonly href: string
  readonly page: string
  readonly problem: LinkProblem
}

export interface BuiltSite {
  readonly files: ReadonlySet<string>
  readonly pages: ReadonlyMap<string, string>
}
