import { Buffer } from 'node:buffer'
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import lzString from 'lz-string'
import Sqids from 'sqids'
import { SIZES } from './sizes.config.js'

export const readReadme = () => readFileSync(SIZES.readme.url, SIZES.textEncoding)

export const writeReadme = (text: string) => {
  writeFileSync(SIZES.readme.url, text)
}

export const utf8Bytes = (text: string) => Buffer.from(text, SIZES.textEncoding)

export const toBase64Url = (bytes: Uint8Array) => Buffer.from(bytes).toString(SIZES.tokenEncoding)

export const gzip = (bytes: Uint8Array) => gzipSync(bytes, { level: SIZES.gzipLevel })

export const compressToUriComponent = (text: string) => lzString.compressToEncodedURIComponent(text)

export const sqidsId = (ids: readonly number[]) => new Sqids().encode([...ids])
