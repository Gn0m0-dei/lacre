import { SectionName, type SectionText } from './page.model.ts'
import { FormPlace, ValueMode } from './playground.model.ts'

export const PLAYGROUND_IDS = Object.freeze({
  root: 'playground',
  insecure: 'playground-insecure',
  status: 'playground-status',
  encodeToken: 'encode-painted-token',
  encodeFacts: 'encode-facts',
  encodeOutput: 'encode-output',
  encodeWaiting: 'encode-waiting',
  encodeCopy: 'encode-copy',
  encodeOpen: 'encode-open',
  encodeFields: 'encode-fields',
  encodeFieldsBox: 'encode-fields-box',
  encodeJsonBox: 'encode-json-box',
  encodeJsonNote: 'encode-json-note',
  encodeAddField: 'encode-add-field',
  encodeFieldTemplate: 'encode-field-template',
  encodeGenerate: 'encode-generate',
  encodeExpiryChoice: 'encode-expiry-choice',
  encodeDateBox: 'encode-date-box',
  encodePurposeInUse: 'encode-purpose-in-use',
  encodePurposeHint: 'encode-purpose-hint',
  decodeClear: 'decode-clear',
  decodeParts: 'decode-parts',
  decodeToken: 'decode-painted-token',
  decodePurposeBox: 'decode-purpose-box',
  decodePurposeHint: 'decode-purpose-hint',
  decodeWaiting: 'decode-waiting',
  decodeResult: 'decode-result',
  decodeMessage: 'decode-message',
  decodeDetails: 'decode-details',
  decodeRows: 'decode-rows',
  decodeRowsBox: 'decode-rows-box',
  decodeJson: 'decode-json',
  decodeViews: 'decode-views',
  decodeExpiryLabel: 'decode-expiry-label',
  decodeExpiry: 'decode-expiry',
  decodeVersion: 'decode-version',
  decodeSize: 'decode-size',
})

export const tabIdOf = (name: SectionName) => `playground-tab-${name}`

export const panelIdOf = (name: SectionName) => `playground-panel-${name}`

export const controlIdOf = (name: SectionName, place: FormPlace) => `${name}-${place}`

export const problemIdOf = (controlId: string) => `${controlId}-problem`

export const SECTIONS: Readonly<Record<SectionName, SectionText>> = Object.freeze({
  [SectionName.Encode]: { label: 'Encode', caption: 'Turn data into a token' },
  [SectionName.Decode]: { label: 'Decode', caption: 'See what a token holds' },
})

export const VIEW_LABELS = Object.freeze({
  [ValueMode.Fields]: 'Fields',
  [ValueMode.Json]: 'JSON',
})

export const PLAYGROUND_TEXT = Object.freeze({
  sections: 'What to do',
  noScript:
    'This page encrypts inside your browser, so it needs JavaScript. Turn it on for this page and load it again.',
  valueTitle: 'Your data',
  viewAs: 'Show as',
  fieldName: 'Name',
  fieldKind: 'Type',
  fieldValue: 'Value',
  listHint: 'One per line',
  addField: 'Add a field',
  removeField: 'Remove this field',
  removeNamedField: (name: string) => `Remove the field “${name}”`,
  passphrase: 'Passphrase',
  generate: 'Generate another',
  expiry: 'Expires',
  date: 'Day and time',
  purpose: 'Purpose',
  addPurpose: 'Add a purpose (optional)',
  purposeHint:
    'A word that says what the token is for, such as “invoice”. Whoever opens it has to type the same one.',
  tokenTitle: 'Your token',
  copy: 'Copy the token',
  copied: 'Copied',
  copyByHand: 'Selected: copy it with the keyboard',
  openInDecode: 'Open it in Decode',
  expires: 'Expires',
  expired: 'Expired',
  version: 'Version',
  size: 'Size',
  tokenOrLink: 'Token, or a link that has one',
  clear: 'Clear',
  insideTitle: 'What is inside',
  partsTitle: 'The parts of this token',
  noText: 'empty',
})

export const RESULT_TEXT = Object.freeze({
  sealed: 'The token is ready.',
  waiting: 'No token yet. It appears here as soon as every field is right.',
  encodeFailed:
    'This browser could not make the token. Load the page again, or try with another browser.',
  decodeFailed:
    'This browser could not open the token. Load the page again, or try with another browser.',
  noToken: 'Paste a token, and what it holds appears here.',
  noPassphrase: 'Now type the passphrase of this token, and what it holds appears here.',
  noPurpose: 'Correct the purpose, and what the token holds appears here.',
  size: (characters: number, bytes: number) => `${characters} characters (${bytes} bytes)`,
})

export const PAUSES = Object.freeze({
  problemMilliseconds: 700,
  announceMilliseconds: 900,
  copiedMilliseconds: 2000,
})

export const MIN_LIST_LINES = 2

export const LINE_BREAKS = /[\r\n]+/g

export const MILLISECONDS_PER_MINUTE = 60_000
