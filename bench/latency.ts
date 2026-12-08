import { decode, encode, idSet, Mode } from '@gn0m0-dei/lacre'
import { BENCH } from './bench.config.js'
import type { TableColumn } from './bench.model.js'
import { demoKeys, demoMasterKey } from './keys.utils.js'
import { runtimeVersion, writeOutput } from './latency.adapter.js'
import { LATENCY } from './latency.config.js'
import {
  LatencyOperation,
  type LatencyResult,
  type TimedOperation,
  type TimedOperations,
} from './latency.model.js'
import { sampleIds } from './sample.utils.js'
import { deriveSubkey } from './subkey.utils.js'
import { datasetLabel, formatNumber, formatTable } from './table.utils.js'

const { caption } = LATENCY

const keys = demoKeys()

const ids = sampleIds(BENCH.latencyDataset)

const encodeIds = (mode: Mode) => encode(ids, { codec: idSet, mode, keys, purpose: BENCH.purpose })

const decodeIds = (token: string, mode: Mode) =>
  decode(token, { codecs: { idSet }, mode, keys, purpose: BENCH.purpose })

const repeat = async (runs: number, operation: TimedOperation) => {
  for (const _run of Array.from({ length: runs })) {
    await operation()
  }
}

const meanMicroseconds = async (operation: TimedOperation) => {
  await repeat(LATENCY.warmupRuns, operation)
  const start = performance.now()
  await repeat(LATENCY.measuredRuns, operation)
  const elapsed = performance.now() - start
  return (elapsed * LATENCY.microsecondsPerMillisecond) / LATENCY.measuredRuns
}

const timedOperations = async () => {
  const masterKey = demoMasterKey()
  const signToken = await encodeIds(Mode.Sign)
  const sealToken = await encodeIds(Mode.Seal)
  const operations: TimedOperations = {
    [LatencyOperation.EncodeSign]: async () => {
      await encodeIds(Mode.Sign)
    },
    [LatencyOperation.DecodeSign]: async () => {
      await decodeIds(signToken, Mode.Sign)
    },
    [LatencyOperation.EncodeSeal]: async () => {
      await encodeIds(Mode.Seal)
    },
    [LatencyOperation.DecodeSeal]: async () => {
      await decodeIds(sealToken, Mode.Seal)
    },
    [LatencyOperation.DeriveAndImportSignSubkey]: async () => {
      await deriveSubkey(masterKey, Mode.Sign, BENCH.purpose)
    },
    [LatencyOperation.DeriveAndImportSealSubkey]: async () => {
      await deriveSubkey(masterKey, Mode.Seal, BENCH.purpose)
    },
  }
  return operations
}

const measureOperations = async (operations: TimedOperations) => {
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

const latencyColumns = () => {
  const columns: readonly TableColumn<LatencyResult>[] = [
    { header: LATENCY.operationHeader, cellOf: ({ operation }) => operation },
    {
      header: LATENCY.meanHeader,
      cellOf: ({ microseconds }) => formatNumber(microseconds, LATENCY.meanFormat),
    },
  ]
  return columns
}

const runsLabel = () =>
  `${formatNumber(LATENCY.measuredRuns, BENCH.integerFormat)}${caption.runsSeparator}${formatNumber(LATENCY.warmupRuns, BENCH.integerFormat)}${caption.warmupSuffix}`

const captionLine = () =>
  [
    caption.title,
    `${datasetLabel(BENCH.latencyDataset)}${caption.idsSuffix}`,
    runsLabel(),
    `${caption.runtimePrefix}${runtimeVersion()}`,
  ].join(caption.separator)

const results = await measureOperations(await timedOperations())
writeOutput(
  `${captionLine()}${BENCH.paragraphBreak}${formatTable(latencyColumns(), results)}${BENCH.lineBreak}`,
)
