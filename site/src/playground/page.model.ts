import type {
  ApplyResult,
  AsyncRun,
  FormPlace,
  FormProblem,
  PassphraseHolder,
  PauseBefore,
} from './playground.model.ts'

export interface ElementClass<Target extends Element> {
  new (): Target
  readonly prototype: Target
}

export type FormControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement

export enum SectionName {
  Encode = 'encode',
  Decode = 'decode',
}

export interface SectionText {
  readonly label: string
  readonly caption: string
}

export interface ReadableRow {
  readonly name: string
  readonly kindLabel: string
  readonly text: string
}

export interface PurposeNeed {
  readonly isUnopened: boolean
  readonly isInUse: boolean
  readonly purpose: string
}

export interface PlacedProblems {
  readonly problems: readonly FormProblem[]
  readonly place: FormPlace
  readonly fieldIndex: number
}

export interface TokenHandover extends PassphraseHolder {
  readonly token: string
  readonly purpose: string
}

export interface Announcer {
  readonly say: (text: string) => void
  readonly hush: () => void
}

export interface EncodeSection {
  readonly handover: () => Promise<TokenHandover>
}

export interface DecodeSection {
  readonly receive: (handover: TokenHandover) => void
  readonly isUntouched: () => boolean
}

export type Check = () => boolean

export interface Refresh<Input, Result> {
  readonly run: AsyncRun<Input, Result>
  readonly pauseBefore: PauseBefore<Input>
  readonly setStale: (isStale: boolean) => void
  readonly apply: ApplyResult<Result>
  readonly fail: (error: Error) => void
}

export interface SectionTabs {
  readonly show: (name: SectionName) => void
}

export type Listener = () => void

export type ChooseSection = (name: SectionName) => void

export type UseRule = (control: FormControl) => boolean

export enum RowPart {
  Value = 'value',
  Remove = 'remove',
}
