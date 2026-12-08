import type { HeroCover } from './home.model.ts'

export const HOW_IT_WORKS_ALT =
  'How lacre works, next to the usual way. The usual way: the server stores the state in a database row, puts a random id in the link, looks the id up on every visit, and a job deletes expired rows. With lacre: the server seals the state and its expiry into the link itself and checks the seal when the link comes back; a changed byte breaks the seal, and nothing is stored. The link cycles through uses: shared favorites, a comparison, an unsubscribe link, a guest order, a download and a draft preview.'

export const HERO: HeroCover = Object.freeze({
  link: Object.freeze({
    prefix: 'https://example.com/unsubscribe?t=',
    token: 'FgEBbPlhGkIRePLCy7IgLNfv4RirQR-dnyvOL2yxj2AVOoXn0iQ',
  }),
  pageTitleId: '_top',
  primitives: 'HMAC-SHA256 · AES-256-GCM',
})
