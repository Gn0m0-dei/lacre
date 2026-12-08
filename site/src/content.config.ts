import { docsSchema } from '@astrojs/starlight/schema'
import { defineCollection } from 'astro:content'
import { docsWithSpecification } from '#helpers/docs-loader.ts'

export const collections = {
  docs: defineCollection({ loader: docsWithSpecification(), schema: docsSchema() }),
}
