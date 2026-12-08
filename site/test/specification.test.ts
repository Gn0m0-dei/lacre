import { describe, expect, it } from 'vite-plus/test'
import { specificationPage } from '#helpers/specification.ts'
import { SPECIFICATION_MESSAGES } from '#helpers/specification.config.ts'

const TITLE = 'lacre v1 wire format'
const BODY = ['', 'This document is normative.', '', '## 1. Conventions'].join('\n')

describe('specificationPage', () => {
  it('takes the level-1 heading as the title and keeps the rest as the body', () => {
    expect(specificationPage(`# ${TITLE}\n${BODY}`)).toEqual({ body: BODY, title: TITLE })
  })

  it('refuses a specification whose first line is not a level-1 heading', () => {
    expect(() => specificationPage(`## ${TITLE}\n${BODY}`)).toThrow(
      SPECIFICATION_MESSAGES.missingTitle,
    )
  })
})
