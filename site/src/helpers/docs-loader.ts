import { readFile } from 'node:fs/promises'
import { docsLoader } from '@astrojs/starlight/loaders'
import type { Loader, LoaderContext } from 'astro/loaders'
import { specificationPage } from './specification.ts'
import { SPECIFICATION } from './specification.config.ts'

const loadSpecification = async (context: LoaderContext) => {
  const source = new URL(SPECIFICATION.source, context.config.root)
  const markdown = await readFile(source, SPECIFICATION.textEncoding)
  const { body, title } = specificationPage(markdown)
  const data = await context.parseData({
    data: { description: SPECIFICATION.description, editUrl: SPECIFICATION.editUrl, title },
    filePath: SPECIFICATION.filePath,
    id: SPECIFICATION.id,
  })
  context.store.set({
    body,
    data,
    digest: context.generateDigest(markdown),
    filePath: SPECIFICATION.filePath,
    id: SPECIFICATION.id,
    rendered: await context.renderMarkdown(body, { fileURL: source }),
  })
}

export const docsWithSpecification = (): Loader => {
  const docs = docsLoader()
  return {
    load: async (context) => {
      await docs.load(context)
      await loadSpecification(context)
    },
    name: SPECIFICATION.loader,
  }
}
