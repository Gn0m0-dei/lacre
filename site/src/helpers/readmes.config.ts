import { SITE } from '#config/site.ts'

export const README = Object.freeze({
  codeSpan: /`([^`]+)`/g,
  fenceOpen: /^(\s*)(`{3,}|~{3,})\s*([^\s`]*)/,
  languagePages: `${SITE.origin}${SITE.base}/languages/`,
  marker: /^\s*<!--\s*example:\s*(\S+)\s*-->\s*$/,
  plainFormats: ['', 'text'],
  relativeLink: /\]\((\.\.\/[^\s)]*)/g,
  rootRelativeLink: /\]\((?!#|[a-z][a-z\d+.-]*:)([^\s)]+)/gi,
  sitePrefix: `${SITE.origin}${SITE.base}`,
  tableRow: /^\s*\|/,
  urlEnd: /[\s)"'<>\]]/,
})
