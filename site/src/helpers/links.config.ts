export const LINKS = Object.freeze({
  anchor: /\sid="([^"]+)"/g,
  encodedAmpersand: '&amp;',
  ampersand: '&',
  hashMark: '#',
  external: /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i,
  href: /\shref="([^"]*)"/g,
  indexPage: 'index.html',
  origin: 'https://links.invalid',
  separator: '/',
})
