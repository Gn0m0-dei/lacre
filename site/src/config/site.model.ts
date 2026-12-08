export interface SocialImage {
  readonly alt: string
  readonly path: string
}

export interface SiteConfig {
  readonly base: string
  readonly description: string
  readonly editBase: string
  readonly origin: string
  readonly repository: string
  readonly socialImage: SocialImage
  readonly title: string
}
