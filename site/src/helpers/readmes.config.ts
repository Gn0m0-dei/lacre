import { SITE } from '#config/site.ts'

export const README = Object.freeze({
  codeSpan: /`([^`]+)`/g,
  fenceOpen: /^(\s*)(`{3,}|~{3,})\s*([^\s`]*)/,
  languagePages: `${SITE.origin}${SITE.base}/languages/`,
  marker: /^\s*<!--\s*example:\s*(\S+)\s*-->\s*$/,
  plainFormats: ['', 'text'],
  linkTargets: [
    /\]\(([^\s)]+)/g,
    /\b(?:src|href)=["']([^"']+)["']/gi,
    /^\s{0,3}\[[^\]]+\]:\s*<?([^\s>]+)/g,
  ],
  absoluteOrAnchor: /^(?:#|[a-z][a-z\d+.-]*:)/i,
  parentPath: '../',
  sitePrefix: `${SITE.origin}${SITE.base}`,
  tableRow: /^\s*\|/,
  urlEnd: /[\s)"'<>\]]/,
})
