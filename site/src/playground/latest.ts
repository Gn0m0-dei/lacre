import type { ApplyResult, AsyncRun, PauseBefore } from './playground.model.ts'

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds)
  })

export const latestOnly = <Input, Result>(
  run: AsyncRun<Input, Result>,
  apply: ApplyResult<Result>,
  pauseBefore: PauseBefore<Input> = () => 0,
) => {
  let latestCall = 0
  return async (input: Input) => {
    latestCall += 1
    const call = latestCall
    const pause = pauseBefore(input)
    if (pause) {
      await wait(pause)
    }
    if (call !== latestCall) {
      return
    }
    await run(input).then(
      (result) => {
        if (call === latestCall) {
          apply(result)
        }
      },
      (error: unknown) => {
        if (call === latestCall) {
          throw error
        }
      },
    )
  }
}
