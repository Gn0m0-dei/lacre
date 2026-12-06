import { definePlugin } from 'vite-plus/lint/plugins'
import { expressionsNotLoops } from './expressions-not-loops.rule.ts'
import { LINT } from './lint.config.ts'

export default definePlugin({
  meta: { name: LINT.pluginName },
  rules: { [LINT.ruleNames.expressionsNotLoops]: expressionsNotLoops },
})
