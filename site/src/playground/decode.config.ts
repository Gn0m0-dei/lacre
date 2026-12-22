export const TOKEN_TEXT = Object.freeze({
  separator: /%(?:25)*[0-9a-f]{2}|[^\w-]+/i,
  whiteSpace: /\s+/,
  lineBreak: /\r?\n|\r/,
  paragraphBreak: /(?:\r?\n[^\S\r\n]*){2,}/,
  apart: /^[A-Z]?[a-z]{4,}$|:\/\//,
  minLineLength: 20,
  whole: /^I[A-P][\w-]{45,}$/,
  current: /^I[A-P][\w-]{20,}$/,
  old: /^[EF](?=[\w-]*[A-Z\d])[\w-]{25,}$/,
})

export const TOKEN_PROBLEMS = Object.freeze({
  empty: 'Paste a token, or a link that has one.',
  notAToken:
    'There is no lacre token here, or its start is missing or was changed. Paste the whole token, or the whole link.',
})

export const DECODE_TEXT = Object.freeze({
  opened: 'It opens. This is everything inside.',
  expired: (expiry: string) =>
    `This token expired on ${expiry}. The passphrase is right, so this page still shows what was inside, but an application that uses lacre refuses it.`,
  unopened:
    'It does not open. The passphrase is not the right one, the token was changed or is not complete, or it was made with a purpose. There is no way to tell which.',
  unopenedWithPurpose:
    'It does not open. The passphrase or the purpose is not the right one, or the token was changed or is not complete. There is no way to tell which.',
  purposeHint:
    'If the token was made with a purpose, type it here exactly as it was written. If not, leave this empty.',
  oldVersion:
    'This looks like a token of version 1 of lacre, and this page only opens version 2. Open it with version 1, or make it again.',
})
