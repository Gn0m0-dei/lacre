export const REGION = Object.freeze({
  start: /^\s*(?:\/\/|#)\s*#?region\s+(\S+)\s*$/,
  end: /^\s*(?:\/\/|#)\s*#?endregion\s*$/,
  id: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  lineBreak: /\r?\n/,
  newline: '\n',
  segmentSeparator: '\n\n',
})

export const REGION_MESSAGES = Object.freeze({
  unclosed: (where: string, id: string) => `${where}: region ${id} is never closed`,
  stray: (where: string) => `${where}: #endregion without #region`,
  nested: (where: string, inner: string, outer: string) =>
    `${where}: region ${inner} opens inside region ${outer}`,
  invalidId: (where: string, id: string) => `${where}: region id ${id} is not kebab-case`,
})
