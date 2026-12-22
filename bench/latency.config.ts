export const LATENCY = Object.freeze({
  warmupRuns: 500,
  measuredRuns: 5_000,
  preparationRuns: 20,
  microsecondsPerMillisecond: 1_000,
  meanFormat: Object.freeze({ maximumSignificantDigits: 3 }),
  operationHeader: 'Operation',
  meanHeader: 'Mean (µs)',
  title: 'lacre latency per operation',
  separator: ', ',
})
