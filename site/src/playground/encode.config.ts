import { ExpiryChoice, type FixedExpiryChoice } from './playground.model.ts'

export const LIFETIMES: Readonly<Record<FixedExpiryChoice, number>> = Object.freeze({
  [ExpiryChoice.Hour]: 3600,
  [ExpiryChoice.Day]: 86_400,
  [ExpiryChoice.Week]: 604_800,
})

export const EXPIRY_CHOICE_LABELS = Object.freeze({
  [ExpiryChoice.Never]: 'Never',
  [ExpiryChoice.Hour]: 'In an hour',
  [ExpiryChoice.Day]: 'In a day',
  [ExpiryChoice.Week]: 'In a week',
  [ExpiryChoice.Date]: 'On a date',
})

export const EXPIRY_PROBLEMS = Object.freeze({
  noDate: 'Choose the day and the time when it expires.',
  past: 'That moment has already passed. Choose a later one.',
  tooFar: 'That date is too far away. Choose one before 31 December 9999.',
})
