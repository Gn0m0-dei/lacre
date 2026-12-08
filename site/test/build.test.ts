import { existsSync, readFileSync } from 'node:fs'
import { assert, describe, expect, it } from 'vite-plus/test'
import { SITE } from '#config/site.ts'
import { BUILD_FIRST, HOME_PAGE, TEXT_ENCODING } from '#test/built-site.fixtures.ts'

describe('the built site', () => {
  it('has a home page titled with the site title', () => {
    assert.isTrue(existsSync(HOME_PAGE), BUILD_FIRST)
    expect(readFileSync(HOME_PAGE, TEXT_ENCODING)).toMatch(new RegExp(`<title>[^<]*${SITE.title}`))
  })
})
