import { startDecode } from './decode-page.adapter.ts'
import { boxOf, createAnnouncer } from './dom.adapter.ts'
import { startEncode } from './encode-page.adapter.ts'
import { PLAYGROUND_IDS } from './page.config.ts'
import { SectionName } from './page.model.ts'
import { createHandOver } from './page.ts'
import { startTabs } from './tabs.adapter.ts'

const startSections = () => {
  const announcer = createAnnouncer()
  const decode = startDecode(announcer)
  const encode = startEncode(announcer, () => {
    tabs.show(SectionName.Decode)
    void handOver.whenAsked()
  })
  const handOver = createHandOver(encode, decode)
  const tabs = startTabs((name) => {
    if (name === SectionName.Decode) {
      void handOver.whileUntouched()
    }
  })
}

export const startPlayground = () => {
  boxOf(PLAYGROUND_IDS.insecure).hidden = isSecureContext
  boxOf(PLAYGROUND_IDS.root).hidden = !isSecureContext
  if (isSecureContext) {
    startSections()
  }
}
