import type { LacreValue } from '#repo/packages/lacre/src/lacre.model.ts'

export enum FieldKind {
  Text = 'text',
  Number = 'number',
  Boolean = 'boolean',
  List = 'list',
  NumberList = 'number-list',
}

export enum BooleanText {
  True = 'true',
  False = 'false',
}

export enum ValueMode {
  Fields = 'fields',
  Json = 'json',
}

export enum FormPlace {
  FieldName = 'field-name',
  FieldText = 'field-text',
  Json = 'json',
  Passphrase = 'passphrase',
  Expiry = 'expiry',
  Purpose = 'purpose',
  Token = 'token',
}

export interface FormProblem {
  readonly place: FormPlace
  readonly message: string
  readonly fieldIndex?: number
}

export interface ValueField {
  readonly name: string
  readonly kind: FieldKind
  readonly text: string
}

export interface ValueForm {
  readonly mode: ValueMode
  readonly fields: readonly ValueField[]
  readonly json: string
}

export interface ValidValue {
  readonly isValid: true
  readonly value: LacreValue
}

export interface InvalidValue {
  readonly isValid: false
  readonly problems: readonly FormProblem[]
}

export type ValueReading = ValidValue | InvalidValue

export interface FieldsReading {
  readonly fields: readonly ValueField[]
  readonly misfits: readonly string[]
}

export interface ModeSwitch {
  readonly form: ValueForm
  readonly problems: readonly FormProblem[]
}

export type FieldReader = (text: string) => LacreValue

export interface JsonReader<Value> {
  parse(text: string): Value
}

export enum ExpiryChoice {
  Never = 'never',
  Hour = 'hour',
  Day = 'day',
  Week = 'week',
  Date = 'date',
}

export type FixedExpiryChoice = ExpiryChoice.Hour | ExpiryChoice.Day | ExpiryChoice.Week

export interface ExpiryForm {
  readonly choice: ExpiryChoice
  readonly date: string
}

export interface Lifetime {
  readonly expiresIn?: number
}

export interface LifetimeReading {
  readonly lifetime: Lifetime
  readonly problems: readonly FormProblem[]
}

export interface PassphraseHolder {
  readonly passphrase: string
}

export interface EncodeForm extends PassphraseHolder {
  readonly value: ValueForm
  readonly expiry: ExpiryForm
  readonly purpose: string
}

export interface DecodeForm extends PassphraseHolder {
  readonly token: string
  readonly purpose: string
}

export interface TokenSize {
  readonly characters: number
  readonly bytes: number
}

export interface TokenExpiry {
  readonly expiresAt?: Date
}

export interface TokenFacts extends TokenExpiry {
  readonly token: string
  readonly expiryText: string
  readonly version: number
  readonly size: TokenSize
}

export enum EncodeStatus {
  Sealed = 'sealed',
  Invalid = 'invalid',
}

export interface SealedResult extends TokenFacts {
  readonly status: EncodeStatus.Sealed
}

export interface InvalidEncodeResult {
  readonly status: EncodeStatus.Invalid
  readonly problems: readonly FormProblem[]
}

export type EncodeResult = SealedResult | InvalidEncodeResult

export enum DecodeStatus {
  Opened = 'opened',
  Expired = 'expired',
  Unopened = 'unopened',
  OldVersion = 'old-version',
  Invalid = 'invalid',
}

export interface OpenedResult extends TokenFacts {
  readonly status: DecodeStatus.Opened | DecodeStatus.Expired
  readonly message: string
  readonly value: LacreValue
  readonly valueText: string
}

export interface UnopenedResult {
  readonly status: DecodeStatus.Unopened
  readonly token: string
  readonly message: string
  readonly purposeHint: string
}

export interface OldVersionResult {
  readonly status: DecodeStatus.OldVersion
  readonly token: string
  readonly message: string
}

export interface InvalidDecodeResult {
  readonly status: DecodeStatus.Invalid
  readonly problems: readonly FormProblem[]
}

export type DecodeResult = OpenedResult | UnopenedResult | OldVersionResult | InvalidDecodeResult

export enum PartKind {
  Version = 'version',
  Random = 'random',
  Data = 'data',
  Seal = 'seal',
}

export interface TokenPart {
  readonly kind: PartKind
  readonly text: string
}

export interface PartText {
  readonly label: string
  readonly description: string
}

export interface PartStart {
  readonly kind: PartKind
  readonly start: number
}

export type AsyncRun<Input, Result> = (input: Input) => Promise<Result>

export type ApplyResult<Result> = (result: Result) => void

export type PauseBefore<Input> = (input: Input) => number
