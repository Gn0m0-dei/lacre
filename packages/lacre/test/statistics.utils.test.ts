import { constant } from 'fast-check'
import { describe, expect, it } from 'vite-plus/test'
import { ExpiryBoundary } from './fixtures.model.js'
import { FIXTURES } from './lacre.fixtures.js'
import { sampledLabels } from './statistics.utils.js'

const { propertyRuns, reference } = FIXTURES.expiry

const boundaries = Object.values(ExpiryBoundary)

describe('statistics helper', () => {
  it('reports every label the sampled values carry, without the share of runs fast-check appends', () => {
    expect(
      new Set(sampledLabels(constant(boundaries), propertyRuns, reference.statisticsSuffix)),
    ).toStrictEqual(new Set(boundaries))
  })

  it('reports no label when no sampled value carries one', () => {
    expect(sampledLabels(constant([]), propertyRuns, reference.statisticsSuffix)).toStrictEqual([])
  })
})
