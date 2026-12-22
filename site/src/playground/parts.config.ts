import { LACRE } from '#repo/packages/lacre/src/lacre.config.ts'
import { PartKind, type PartText } from './playground.model.ts'

export const TOKEN_LAYOUT = Object.freeze({
  bitsPerCharacter: 6,
  bitsPerByte: 8,
  randomOffset: LACRE.token.randomOffset,
  dataOffset: LACRE.token.sealedOffset,
  sealLength: 16,
})

export const PART_TEXTS: Readonly<Record<PartKind, PartText>> = Object.freeze({
  [PartKind.Version]: {
    label: 'Version',
    description: 'Says which format of lacre the token uses.',
  },
  [PartKind.Random]: {
    label: 'Random part',
    description: 'New in every token, so the same value never gives the same token twice.',
  },
  [PartKind.Data]: {
    label: 'Encrypted data',
    description: 'Your value and its expiry. Nobody can read them without the passphrase.',
  },
  [PartKind.Seal]: {
    label: 'Seal',
    description: 'Proves that nothing was changed. If anything was, the token does not open.',
  },
})
