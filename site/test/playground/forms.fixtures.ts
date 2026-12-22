import { EXAMPLE_VALUE } from '#playground/fields.config.ts'
import {
  type DecodeForm,
  type EncodeForm,
  ExpiryChoice,
  type ExpiryForm,
  FormPlace,
  type ValueForm,
  ValueMode,
} from '#playground/playground.model.ts'
import type { DecodeProblemCase, EncodeProblemCase, ExpiryCase } from './playground.model.ts'

export const PASSPHRASE = 'test-vectors-only-passphrase'

export const NOW = new Date('2026-03-10T09:30:15.900Z')

export const encodeFormWith = (change: Partial<EncodeForm> = {}): EncodeForm => ({
  value: EXAMPLE_VALUE,
  passphrase: PASSPHRASE,
  expiry: { choice: ExpiryChoice.Never, date: '' },
  purpose: '',
  ...change,
})

export const decodeFormWith = (change: Partial<DecodeForm> = {}): DecodeForm => ({
  token: '',
  passphrase: PASSPHRASE,
  purpose: '',
  ...change,
})

export const jsonValue = (json: string): ValueForm => ({ mode: ValueMode.Json, fields: [], json })

const onDate = (date: string): ExpiryForm => ({ choice: ExpiryChoice.Date, date })

export const EXPIRY_CASES: readonly ExpiryCase[] = [
  {
    title: 'an hour',
    expiry: { choice: ExpiryChoice.Hour, date: '' },
    expiresAt: new Date('2026-03-10T10:30:15Z'),
  },
  {
    title: 'a day',
    expiry: { choice: ExpiryChoice.Day, date: '' },
    expiresAt: new Date('2026-03-11T09:30:15Z'),
  },
  {
    title: 'a week, whatever date was typed before',
    expiry: { choice: ExpiryChoice.Week, date: '2020-01-01T00:00' },
    expiresAt: new Date('2026-03-17T09:30:15Z'),
  },
  {
    title: 'a date, in the time zone of the reader',
    expiry: onDate('2026-07-01T12:00'),
    expiresAt: new Date('2026-07-01T10:00:00Z'),
  },
  {
    title: 'the last date allowed',
    expiry: onDate('9999-12-31T23:59'),
    expiresAt: new Date('9999-12-31T22:59:00Z'),
  },
]

export const ENCODE_PROBLEM_CASES: readonly EncodeProblemCase[] = [
  {
    title: 'JSON that is not valid',
    change: { value: jsonValue('{') },
    place: FormPlace.Json,
    message:
      'This is not valid JSON. Check that every text and every name has double quotes, and that no comma or bracket is missing or left over.',
  },
  {
    title: 'a short passphrase',
    change: { passphrase: 'short' },
    place: FormPlace.Passphrase,
    message: 'The passphrase needs at least 16 characters, and this one has 5.',
  },
  {
    title: 'a date left empty',
    change: { expiry: onDate('') },
    place: FormPlace.Expiry,
    message: 'Choose the day and the time when it expires.',
  },
  {
    title: 'a date in the past',
    change: { expiry: onDate('2026-03-10T10:30') },
    place: FormPlace.Expiry,
    message: 'That moment has already passed. Choose a later one.',
  },
  {
    title: 'a date in the year 10000',
    change: { expiry: onDate('10000-01-02T00:00') },
    place: FormPlace.Expiry,
    message: 'That date is too far away. Choose one before 31 December 9999.',
  },
  {
    title: 'a purpose of 256 bytes',
    change: { purpose: 'ñ'.repeat(128) },
    place: FormPlace.Purpose,
    message:
      'The purpose is too long. It can have up to 255 plain letters, and fewer with accents or emoji.',
  },
  {
    title: 'a purpose with half of a character',
    change: { purpose: '\ud83d' },
    place: FormPlace.Purpose,
    message:
      'The purpose holds half of a character, such as a cut emoji. Delete it and type it again.',
  },
]

const NOT_A_TOKEN =
  'There is no lacre token here, or its start is missing or was changed. Paste the whole token, or the whole link.'

const notAToken = (title: string, token: string): DecodeProblemCase => ({
  title,
  change: { token },
  place: FormPlace.Token,
  message: NOT_A_TOKEN,
})

export const DECODE_PROBLEM_CASES: readonly DecodeProblemCase[] = [
  {
    title: 'nothing pasted',
    change: { token: ' \n ' },
    place: FormPlace.Token,
    message: 'Paste a token, or a link that has one.',
  },
  notAToken('a word', 'Hello'),
  notAToken('a link with no token', 'https://shop.example/products?page=3#top'),
  notAToken('a sentence', 'Here is the thing that you asked me for yesterday'),
  notAToken(
    'a token of no known version',
    'MAVKupflXKoarTcqDclRET6WYcAYcnEt-pc6lE7AQyGdx0dULCM65MI',
  ),
]
