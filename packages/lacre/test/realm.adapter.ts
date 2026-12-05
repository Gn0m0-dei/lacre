import { runInNewContext } from 'node:vm'
import type { ForeignRealm } from './fixtures.model.js'

const realm: ForeignRealm = { runInNewContext }

export const foreignBytes = (script: string) => realm.runInNewContext(script)
