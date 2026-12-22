import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { latestOnly } from '#playground/latest.ts'
import type { ApplyResult, AsyncRun } from '#playground/playground.model.ts'

const deferredRun = () => {
  const runs = new Map<string, PromiseWithResolvers<string>>()
  const run = (input: string) => {
    const deferred = Promise.withResolvers<string>()
    runs.set(input, deferred)
    return deferred.promise
  }
  return { run, runs }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('latestOnly', () => {
  it('drops the late answer to an old keystroke', async () => {
    const { run, runs } = deferredRun()
    const apply = vi.fn<ApplyResult<string>>()
    const runLatest = latestOnly(run, apply)

    const calls = [runLatest('older'), runLatest('newer')]
    runs.get('newer')?.resolve('newer result')
    runs.get('older')?.resolve('older result')
    await Promise.all(calls)

    expect(apply.mock.calls).toStrictEqual([['newer result']])
  })

  it('drops an old answer that arrives before the new one', async () => {
    const { run, runs } = deferredRun()
    const apply = vi.fn<ApplyResult<string>>()
    const runLatest = latestOnly(run, apply)

    const calls = [runLatest('older'), runLatest('newer')]
    runs.get('older')?.resolve('older result')
    await calls.at(0)
    expect(apply).not.toHaveBeenCalled()

    runs.get('newer')?.resolve('newer result')
    await Promise.all(calls)
    expect(apply.mock.calls).toStrictEqual([['newer result']])
  })

  it('runs only the last of the inputs that arrive within the pause', async () => {
    vi.useFakeTimers()
    const run = vi.fn<AsyncRun<string, string>>((input) => Promise.resolve(input))
    const apply = vi.fn<ApplyResult<string>>()
    const runLatest = latestOnly(run, apply, () => 250)

    const calls = [runLatest('a')]
    await vi.advanceTimersByTimeAsync(249)
    calls.push(runLatest('ab'))
    await vi.advanceTimersByTimeAsync(249)
    expect(run).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    await Promise.all(calls)
    expect(run.mock.calls).toStrictEqual([['ab']])
    expect(apply.mock.calls).toStrictEqual([['ab']])
  })

  it('drops the failure of an old call, as it drops its answer', async () => {
    const { run, runs } = deferredRun()
    const apply = vi.fn<ApplyResult<string>>()
    const runLatest = latestOnly(run, apply)

    const calls = [runLatest('older'), runLatest('newer')]
    runs.get('newer')?.resolve('newer result')
    runs.get('older')?.reject(new Error('late failure'))

    await expect(Promise.all(calls)).resolves.toHaveLength(2)
    expect(apply.mock.calls).toStrictEqual([['newer result']])
  })

  it('rejects with the failure of its run and applies nothing', async () => {
    const failure = new Error('failed run')
    const apply = vi.fn<ApplyResult<string>>()

    await expect(latestOnly(() => Promise.reject(failure), apply)('input')).rejects.toBe(failure)
    expect(apply).not.toHaveBeenCalled()
  })
})
