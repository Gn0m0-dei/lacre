import { SPECIFICATION, SPECIFICATION_MESSAGES } from './specification.config.ts'
import type { SpecificationPage } from './specification.model.ts'

export const specificationPage = (markdown: string): SpecificationPage => {
  const [heading = '', ...body] = markdown.split(SPECIFICATION.lineBreak)
  if (!heading.startsWith(SPECIFICATION.titleMark)) {
    throw new Error(SPECIFICATION_MESSAGES.missingTitle)
  }
  return {
    body: body.join(SPECIFICATION.lineBreak),
    title: heading.slice(SPECIFICATION.titleMark.length),
  }
}
