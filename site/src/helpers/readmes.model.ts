import type { InstallBlock } from '#config/install.model.ts'
import type { Language } from '#config/languages.model.ts'
import type { BuiltSite } from './links.model.ts'

export enum ReadmeProblem {
  BrokenSiteLink = 'broken site link',
  ChangedExample = 'changed example',
  ChangedInstallLine = 'changed install line',
  RelativeLink = 'relative link',
  UnknownExample = 'unknown example',
  UnmarkedCode = 'unmarked code',
}

export interface Readme {
  readonly file: string
  readonly language: Language
  readonly text: string
}

export interface ReadmeSources {
  readonly examples: ReadonlyMap<Language, ReadonlyMap<string, string>>
  readonly install: Readonly<Record<Language, readonly InstallBlock[]>>
  readonly site: BuiltSite
}

export interface ReadmeFinding {
  readonly file: string
  readonly line: number
  readonly problem: ReadmeProblem
  readonly subject: string
}

export interface FencedBlock {
  readonly code: string
  readonly format: string
  readonly line: number
}

export interface OpenFence {
  readonly fence: string
  readonly format: string
  readonly indentation: string
  readonly line: number
  readonly lines: readonly string[]
}

export interface FenceScan {
  readonly blocks: readonly FencedBlock[]
  readonly open?: OpenFence
}
