import type { WrongText } from './token.model.js'

export const PASSPHRASE = 'test-vectors-only-passphrase'

export const NOW = 1_767_225_600

export const MAX_EXPIRY = 253_402_300_799

export const NOT_TEXT: readonly WrongText[] = [
  { label: 'undefined', script: 'undefined' },
  { label: 'null', script: 'null' },
  { label: 'a number', script: '1234567890123456' },
  { label: 'a list', script: '["test-vectors-only-passphrase"]' },
  { label: 'bytes', script: 'new Uint8Array(32)' },
  { label: 'a boxed text', script: 'new String("test-vectors-only-passphrase")' },
]

export const WRONG_LIFETIMES: readonly string[] = [
  '0',
  '-1',
  '0.5',
  '60.5',
  'NaN',
  'Infinity',
  'null',
  '"60"',
  '60n',
  'new Date(0)',
]

export const WRONG_PURPOSES: readonly WrongText[] = [
  { label: 'an empty purpose', script: '""' },
  { label: 'a purpose of 256 bytes', script: '"a".repeat(256)' },
  { label: 'a purpose of 128 characters and 256 bytes', script: '"ñ".repeat(128)' },
  { label: 'a purpose with a lone surrogate', script: '"invoice\\ud83d"' },
]
