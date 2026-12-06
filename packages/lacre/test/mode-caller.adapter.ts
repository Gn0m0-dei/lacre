import { runInNewContext } from 'node:vm'
import { decode, encode } from '#lacre/envelope.js'
import type { DecodeOptions, EncodeOptions } from '#lacre/lacre.model.js'
import type { FavoriteValues, ModeDecoderRealm, ModeEncoderRealm } from './fixtures.model.js'

const MODE_CALLER = Object.freeze({
  callBeforeMode: '(call, input, options) => call(input, { ...options, mode: (',
  callAfterMode: ') })',
})

const encoderRealm: ModeEncoderRealm = { runInNewContext }

const decoderRealm: ModeDecoderRealm = { runInNewContext }

const callerScript = (modeScript: string) =>
  `${MODE_CALLER.callBeforeMode}${modeScript}${MODE_CALLER.callAfterMode}`

export const encodeInMode = (
  value: readonly number[],
  options: EncodeOptions<readonly number[]>,
  modeScript: string,
) => encoderRealm.runInNewContext(callerScript(modeScript))(encode, value, options)

export const decodeInMode = (
  token: string,
  options: DecodeOptions<FavoriteValues>,
  modeScript: string,
) => decoderRealm.runInNewContext(callerScript(modeScript))(decode, token, options)
