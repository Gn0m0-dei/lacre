import type { SiteConfig } from './site.model.ts'

const REPOSITORY = 'https://github.com/Gn0m0-dei/lacre'

export const SITE: SiteConfig = Object.freeze({
  base: '/lacre',
  description:
    'Tamper-proof, compact links with no database, in TypeScript, Python, Go, .NET, Rust, Java and PHP.',
  editBase: `${REPOSITORY}/edit/main/site/`,
  origin: 'https://gn0m0-dei.github.io',
  repository: REPOSITORY,
  socialImage: Object.freeze({
    alt: 'lacre: tamper-proof, compact links with no database, in TypeScript, Python, Go, .NET, Rust, Java and PHP',
    path: '/social-preview.png',
  }),
  title: 'lacre',
})
