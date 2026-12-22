import { describe, expect, it, vi } from 'vite-plus/test'
import { encodeForm } from '#playground/encode.ts'
import {
  asksForPurpose,
  colouredParts,
  createHandOver,
  decodePrompt,
  isAnotherToken,
  localTimeValue,
  passphraseIn,
  placesUsedByKind,
  problemTextAt,
  readableRows,
  refreshWith,
  removeLabel,
  sizeText,
} from '#playground/page.ts'
import { RESULT_TEXT } from '#playground/page.config.ts'
import type { TokenHandover } from '#playground/page.model.ts'
import {
  type ApplyResult,
  DecodeStatus,
  EncodeStatus,
  FieldKind,
  FormPlace,
  type FormProblem,
  PartKind,
  ValueMode,
} from '#playground/playground.model.ts'
import { decodeForm } from '#playground/decode.ts'
import { withKind } from '#playground/fields.ts'
import { decodeFormWith, encodeFormWith, PASSPHRASE } from './forms.fixtures.ts'

const sealedToken = async () => {
  const result = await encodeForm(encodeFormWith())
  return result.status === EncodeStatus.Sealed ? result.token : ''
}

const OLD_TOKEN = 'EAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'

const problem = (place: FormPlace, fieldIndex?: number): FormProblem => ({
  place,
  message: `${place} ${fieldIndex}`,
  ...(fieldIndex !== undefined && { fieldIndex }),
})

describe('colouredParts', () => {
  it('cuts the token of a pasted link, and leaves the rest of the link out', async () => {
    const token = await sealedToken()
    const parts = colouredParts(`https://shop.example/list?q=${token}&page=2`)

    expect(parts.map(({ kind }) => kind)).toStrictEqual(Object.values(PartKind))
    expect(parts.map(({ text }) => text).join('')).toBe(token)
  })

  it.each(['', 'Hello there', OLD_TOKEN])('colours nothing in “%s”', (text) => {
    expect(colouredParts(text)).toStrictEqual([])
  })
})

describe('isAnotherToken', () => {
  it('tells a new token from the one that is there, bare or in a link', async () => {
    const [first, second] = await Promise.all([sealedToken(), sealedToken()])

    expect(isAnotherToken(second, first)).toBe(true)
    expect(isAnotherToken(`https://shop.example/?q=${first}`, first)).toBe(false)
    expect(isAnotherToken('a word', first)).toBe(false)
  })

  it('takes a token of version 1 for another token too', async () => {
    expect(isAnotherToken(OLD_TOKEN, await sealedToken())).toBe(true)
    expect(isAnotherToken(OLD_TOKEN, OLD_TOKEN)).toBe(false)
  })
})

describe('readableRows', () => {
  it('names the type of each field, and writes a boolean as true or false', () => {
    expect(
      readableRows({
        value: { status: ['active', 'pending'], ids: [5, 12], page: 3, open: true, note: '' },
      }),
    ).toStrictEqual([
      { name: 'status', kindLabel: 'Array of strings', text: 'active\npending' },
      { name: 'ids', kindLabel: 'Array of numbers', text: '5\n12' },
      { name: 'page', kindLabel: 'Number', text: '3' },
      { name: 'open', kindLabel: 'Boolean', text: 'true' },
      { name: 'note', kindLabel: 'String', text: '' },
    ])
  })

  it('gives no rows for a value that fields cannot show whole', () => {
    expect(readableRows({ value: { page: 3, filters: { size: 'L' } } })).toStrictEqual([])
    expect(readableRows({ value: [1, 2] })).toStrictEqual([])
  })
})

describe('problemTextAt', () => {
  const problems = [
    problem(FormPlace.FieldName, 0),
    problem(FormPlace.FieldName, 2),
    problem(FormPlace.Passphrase),
  ]

  it('finds the problem of its own row only', () => {
    expect(problemTextAt({ problems, place: FormPlace.FieldName, fieldIndex: 2 })).toBe(
      'field-name 2',
    )
    expect(problemTextAt({ problems, place: FormPlace.FieldName, fieldIndex: 1 })).toBe('')
  })

  it('finds the problem of a field that has no row', () => {
    expect(problemTextAt({ problems, place: FormPlace.Passphrase, fieldIndex: -1 })).toBe(
      'passphrase undefined',
    )
  })
})

describe('decodePrompt', () => {
  it('asks for one thing at a time, the token first', () => {
    const token = problem(FormPlace.Token)
    const passphrase = problem(FormPlace.Passphrase)

    expect(decodePrompt([token, passphrase])).toBe(RESULT_TEXT.noToken)
    expect(decodePrompt([passphrase])).toBe(RESULT_TEXT.noPassphrase)
    expect(decodePrompt([problem(FormPlace.Purpose)])).toBe(RESULT_TEXT.noPurpose)
  })
})

describe('asksForPurpose', () => {
  it('asks only after a token does not open, and never hides a purpose in use', () => {
    const quiet = { isUnopened: false, isInUse: false, purpose: '' }

    expect(asksForPurpose(quiet)).toBe(false)
    expect(asksForPurpose({ ...quiet, isUnopened: true })).toBe(true)
    expect(asksForPurpose({ ...quiet, isInUse: true })).toBe(true)
    expect(asksForPurpose({ ...quiet, purpose: 'invoice' })).toBe(true)
  })
})

describe('localTimeValue', () => {
  it('gives the wall clock of the reader, without the seconds', () => {
    const date = new Date(2026, 6, 1, 12, 34, 56)

    expect(new Date(localTimeValue(date)).toISOString()).toBe('2026-07-01T12:34:00.000Z')
  })
})

describe('the texts of a result', () => {
  it('writes the size in characters and bytes', () => {
    expect(sizeText({ characters: 112, bytes: 84 })).toBe('112 characters (84 bytes)')
  })
})

describe('passphraseIn', () => {
  it.each([`${PASSPHRASE}\n`, `${PASSPHRASE}\r\n`, `test-vectors-\nonly-passphrase`])(
    'drops the line breaks of %j, as an input does',
    (text) => {
      expect(passphraseIn(text)).toBe(PASSPHRASE)
    },
  )

  it('keeps every other space', () => {
    expect(passphraseIn(' four words\tof mine ')).toBe(' four words\tof mine ')
  })

  it('opens a token with a passphrase pasted with a final line break', async () => {
    const token = await sealedToken()
    const result = await decodeForm(
      decodeFormWith({ token, passphrase: passphraseIn(`${PASSPHRASE}\n`) }),
    )

    expect(result.status).toBe(DecodeStatus.Opened)
  })
})

describe('removeLabel', () => {
  it('names the field, once it has a name', () => {
    expect(removeLabel('status')).toBe('Remove the field “status”')
    expect(removeLabel('')).toBe('Remove this field')
  })
})

describe('placesUsedByKind', () => {
  const problemsAfterKind = async (name: string, text: string, kind: FieldKind) => {
    const field = withKind({ name, kind: FieldKind.Text, text }, kind)
    const value = { mode: ValueMode.Fields, fields: [field], json: '' }
    const result = await encodeForm(encodeFormWith({ value }))
    const problems = result.status === EncodeStatus.Invalid ? result.problems : []
    return placesUsedByKind(field)
      .map((place) => problemTextAt({ problems, place, fieldIndex: 0 }))
      .filter(Boolean)
  }

  it('says why the token goes away when a field with no name gets a type', async () => {
    expect(await problemsAfterKind('', '', FieldKind.Boolean)).toStrictEqual([
      'Give this field a name.',
    ])
  })

  it('says why the token goes away when the value does not fit the new type', async () => {
    expect(await problemsAfterKind('search', 'lamp', FieldKind.Number)).toHaveLength(1)
  })

  it('leaves the value of a field with no name alone', () => {
    expect(placesUsedByKind({ name: '' })).toStrictEqual([FormPlace.FieldName])
  })
})

describe('refreshWith', () => {
  const refreshing = () => {
    const steps: string[] = []
    const runs: PromiseWithResolvers<string>[] = []
    const refresh = refreshWith<string, string>({
      run: () => {
        const deferred = Promise.withResolvers<string>()
        runs.push(deferred)
        return deferred.promise
      },
      pauseBefore: () => 0,
      setStale: (isStale) => {
        steps.push(isStale ? 'stale' : 'fresh')
      },
      apply: (result) => {
        steps.push(result)
      },
      fail: ({ message }) => {
        steps.push(message)
      },
    })
    return { refresh, runs, steps }
  }

  it('marks the old result until the new one is there', async () => {
    const { refresh, runs, steps } = refreshing()
    const call = refresh('input')
    expect(steps).toStrictEqual(['stale'])

    runs.at(0)?.resolve('result')
    await call
    expect(steps).toStrictEqual(['stale', 'fresh', 'result'])
  })

  it('keeps the mark while a newer input is worked out', async () => {
    const { refresh, runs, steps } = refreshing()
    const calls = [refresh('older'), refresh('newer')]
    runs.at(0)?.resolve('older result')
    await calls.at(0)
    expect(steps).toStrictEqual(['stale', 'stale'])

    runs.at(1)?.resolve('newer result')
    await Promise.all(calls)
    expect(steps).toStrictEqual(['stale', 'stale', 'fresh', 'newer result'])
  })

  it('takes the mark away when the work fails', async () => {
    const { refresh, runs, steps } = refreshing()
    const call = refresh('input')
    runs.at(0)?.reject(new Error('failure'))
    await call

    expect(steps).toStrictEqual(['stale', 'fresh', 'failure'])
  })
})

describe('createHandOver', () => {
  const EXAMPLE: TokenHandover = { token: 'token', passphrase: PASSPHRASE, purpose: '' }

  const handingOver = () => {
    const sealing = Promise.withResolvers<TokenHandover>()
    const decode = { isUntouched: true }
    const receive = vi.fn<ApplyResult<TokenHandover>>()
    const handOver = createHandOver(
      { handover: () => sealing.promise },
      { receive, isUntouched: () => decode.isUntouched },
    )
    return { sealing, decode, receive, handOver }
  }

  it('fills an untouched Decode with the token of Encode', async () => {
    const { sealing, receive, handOver } = handingOver()
    sealing.resolve(EXAMPLE)
    await handOver.whileUntouched()

    expect(receive.mock.calls).toStrictEqual([[EXAMPLE]])
  })

  it('keeps what was pasted in Decode while Encode was still sealing', async () => {
    const { sealing, decode, receive, handOver } = handingOver()
    const call = handOver.whileUntouched()
    decode.isUntouched = false
    sealing.resolve(EXAMPLE)
    await call

    expect(receive).not.toHaveBeenCalled()
  })

  it('replaces what Decode holds when the reader asks for it', async () => {
    const { sealing, decode, receive, handOver } = handingOver()
    decode.isUntouched = false
    sealing.resolve(EXAMPLE)
    await handOver.whenAsked()

    expect(receive.mock.calls).toStrictEqual([[EXAMPLE]])
  })

  it('hands nothing over when Encode has no token', async () => {
    const { sealing, receive, handOver } = handingOver()
    sealing.resolve({ ...EXAMPLE, token: '' })
    await handOver.whenAsked()

    expect(receive).not.toHaveBeenCalled()
  })
})
