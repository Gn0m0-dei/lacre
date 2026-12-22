import { expect, it } from 'vite-plus/test'
import { readSizesPage } from './sizes.adapter.js'
import { pageWithMeasuredSizes } from './sizes-page.js'

it('the table of sizes in how-it-works.md is the one that the sizes script writes', async () => {
  const page = readSizesPage()

  expect(await pageWithMeasuredSizes(page)).toBe(page)
})
