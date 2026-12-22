import { Buffer } from 'node:buffer'
import { readFileSync, writeFileSync } from 'node:fs'
import { SIZES } from './sizes.config.js'

export const readSizesPage = () => readFileSync(SIZES.page.url, SIZES.textEncoding)

export const writeSizesPage = (text: string) => {
  writeFileSync(SIZES.page.url, text)
}

export const toBase64Url = (text: string) =>
  Buffer.from(text, SIZES.textEncoding).toString(SIZES.tokenEncoding)
