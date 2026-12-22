import { readSizesPage, writeSizesPage } from './sizes.adapter.js'
import { pageWithMeasuredSizes } from './sizes-page.js'

writeSizesPage(await pageWithMeasuredSizes(readSizesPage()))
