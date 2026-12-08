import type { Mode } from '@gn0m0-dei/lacre'

export enum LatencyOperation {
  EncodeSign = 'encode, sign',
  DecodeSign = 'decode, sign',
  EncodeSeal = 'encode, seal',
  DecodeSeal = 'decode, seal',
  DeriveAndImportSignSubkey = 'derive and import sign subkey',
  DeriveAndImportSealSubkey = 'derive and import seal subkey',
}

export type TimedOperation = () => Promise<void>

export type TimedOperations = Readonly<Record<LatencyOperation, TimedOperation>>

export type SubkeyImporter = (subkey: Uint8Array<ArrayBuffer>) => Promise<CryptoKey>

export type SubkeyImporters = Readonly<Record<Mode, SubkeyImporter>>

export interface LatencyResult {
  readonly operation: LatencyOperation
  readonly microseconds: number
}
