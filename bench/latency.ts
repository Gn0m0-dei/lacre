import { createLacre } from '@gn0m0-dei/lacre'
import { BENCH } from './bench.config.js'
import { SampleName, type TableColumn } from './bench.model.js'
import { machineLabels, writeOutput } from './latency.adapter.js'
import { LATENCY } from './latency.config.js'
import {
  type Action,
  LatencyOperation,
  type LatencyResult,
  type TimedOperation,
  type TimedOperations,
} from './latency.model.js'
import { SAMPLES } from './sample.utils.js'
import { formatNumber, formatTable } from './table.utils.js'

const lacre = createLacre({ passphrase: BENCH.passphrase })

const repeat = async (runs: number, action: Action) => {
  for (const _run of Array.from({ length: runs })) {
    await action()
  }
}

const meanMicroseconds = async ({ action, warmupRuns, measuredRuns }: TimedOperation) => {
  await repeat(warmupRuns, action)
  const start = performance.now()
  await repeat(measuredRuns, action)
  const elapsed = performance.now() - start
  return (elapsed * LATENCY.microsecondsPerMillisecond) / measuredRuns
}

const fastOperation = (action: Action) => {
  const { warmupRuns, measuredRuns } = LATENCY
  const operation: TimedOperation = { action, warmupRuns, measuredRuns }
  return operation
}

const sealing = (name: SampleName) =>
  fastOperation(async () => {
    await lacre.seal(SAMPLES[name])
  })

const opening = async (name: SampleName) => {
  const token = await lacre.seal(SAMPLES[name])
  return fastOperation(async () => {
    await lacre.open(token)
  })
}

const preparing: TimedOperation = {
  action: async () => {
    await createLacre({ passphrase: BENCH.passphrase }).seal(null)
  },
  warmupRuns: 1,
  measuredRuns: LATENCY.preparationRuns,
}

const operations: TimedOperations = {
  [LatencyOperation.Prepare]: preparing,
  [LatencyOperation.SealGrid]: sealing(SampleName.Grid),
  [LatencyOperation.OpenGrid]: await opening(SampleName.Grid),
  [LatencyOperation.SealUuids]: sealing(SampleName.ManyUuids),
  [LatencyOperation.OpenUuids]: await opening(SampleName.ManyUuids),
}

const measureOperations = async () => {
  const results: LatencyResult[] = []
  for (const operation of Object.values(LatencyOperation)) {
    const result: LatencyResult = {
      operation,
      microseconds: await meanMicroseconds(operations[operation]),
    }
    results.push(result)
  }
  return results
}

const columns: readonly TableColumn<LatencyResult>[] = [
  { header: LATENCY.operationHeader, cellOf: ({ operation }) => operation },
  {
    header: LATENCY.meanHeader,
    cellOf: ({ microseconds }) => formatNumber(microseconds, LATENCY.meanFormat),
  },
]

const caption = [LATENCY.title, ...machineLabels()].join(LATENCY.separator)
const results = await measureOperations()
writeOutput(`${caption}${BENCH.paragraphBreak}${formatTable(columns, results)}${BENCH.lineBreak}`)
