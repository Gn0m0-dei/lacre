import { LACRE } from './lacre.config.js'
import {
  type ContentReader,
  FixedByte,
  type Head,
  type LacreEntry,
  type LacreValue,
  MajorType,
} from './lacre.model.js'
import { compareKeys, isUuidText, viewOf } from './value.js'

export class MalformedContentError extends Error {
  override name = MalformedContentError.name
  constructor() {
    super(LACRE.value.messages.malformedContent)
  }
}

const textDecoder = new TextDecoder(LACRE.value.textEncoding, { fatal: true, ignoreBOM: true })

const assertRemaining = (reader: ContentReader, length: number) => {
  if (length > reader.bytes.length - reader.offset) {
    throw new MalformedContentError()
  }
}

const takeBytes = (reader: ContentReader, length: number) => {
  assertRemaining(reader, length)
  const start = reader.offset
  reader.offset = start + length
  return reader.bytes.subarray(start, reader.offset)
}

const readBigEndian = (bytes: Uint8Array) =>
  bytes.reduce((value, byte) => value * LACRE.value.byteBase + byte, 0)

const readHead = (reader: ContentReader) => {
  const initial = readBigEndian(takeBytes(reader, 1))
  const major = initial >> LACRE.value.majorShift
  const info = initial & LACRE.value.infoMask
  const [shortestForm] = LACRE.value.argumentForms
  const form = LACRE.value.argumentForms.find((candidate) => candidate.info === info)
  if (form) {
    const argument = readBigEndian(takeBytes(reader, form.length))
    if (argument < form.minimum) {
      throw new MalformedContentError()
    }
    const head: Head = { major, argument }
    return head
  }
  if (shortestForm && info >= shortestForm.minimum) {
    throw new MalformedContentError()
  }
  const head: Head = { major, argument: info }
  return head
}

const assertInteger = (value: number) => {
  if (!Number.isSafeInteger(value)) {
    throw new MalformedContentError()
  }
  return value
}

const readFloat = (reader: ContentReader) => {
  const value = viewOf(takeBytes(reader, LACRE.value.floatLength)).getFloat64(0)
  if (!Number.isFinite(value) || Number.isSafeInteger(value)) {
    throw new MalformedContentError()
  }
  return value
}

const decodeText = (bytes: Uint8Array) => {
  try {
    return textDecoder.decode(bytes)
  } catch {
    throw new MalformedContentError()
  }
}

const readText = (reader: ContentReader, length: number) => {
  const text = decodeText(takeBytes(reader, length))
  if (isUuidText(text)) {
    throw new MalformedContentError()
  }
  return text
}

const readUuid = (reader: ContentReader, tag: number) => {
  const { major, argument } = readHead(reader)
  const isUuid =
    tag === LACRE.uuid.tag && major === MajorType.Bytes && argument === LACRE.uuid.length
  if (!isUuid) {
    throw new MalformedContentError()
  }
  return Array.from(takeBytes(reader, argument), (byte) =>
    byte.toString(LACRE.uuid.radix).padStart(LACRE.uuid.digitsPerByte, LACRE.uuid.zero),
  )
    .join('')
    .replace(LACRE.uuid.digitGroups, LACRE.uuid.hyphenated)
}

const readList = (reader: ContentReader, count: number, level: number) => {
  assertRemaining(reader, count)
  const items: LacreValue[] = []
  while (items.length < count) {
    items.push(readValue(reader, level))
  }
  return items
}

const readKeyBytes = (reader: ContentReader) => {
  const { major, argument } = readHead(reader)
  if (major !== MajorType.Text) {
    throw new MalformedContentError()
  }
  return takeBytes(reader, argument)
}

const readObject = (reader: ContentReader, count: number, level: number) => {
  assertRemaining(reader, count * LACRE.value.minEntryBytes)
  const entries: LacreEntry[] = []
  let previousKey: Uint8Array = new Uint8Array()
  while (entries.length < count) {
    const keyBytes = readKeyBytes(reader)
    if (entries.length && compareKeys(previousKey, keyBytes) >= 0) {
      throw new MalformedContentError()
    }
    entries.push([decodeText(keyBytes), readValue(reader, level)])
    previousKey = keyBytes
  }
  return Object.fromEntries(entries)
}

const nextLevel = (openLevels: number) => {
  if (openLevels >= LACRE.value.maxLevels) {
    throw new MalformedContentError()
  }
  return openLevels + 1
}

const readItem = (reader: ContentReader, openLevels: number): LacreValue => {
  const { major, argument } = readHead(reader)
  switch (major) {
    case MajorType.Unsigned:
      return assertInteger(argument)
    case MajorType.Negative:
      return assertInteger(-1 - argument)
    case MajorType.Text:
      return readText(reader, argument)
    case MajorType.List:
      return readList(reader, argument, nextLevel(openLevels))
    case MajorType.Object:
      return readObject(reader, argument, nextLevel(openLevels))
    case MajorType.Tag:
      return readUuid(reader, argument)
    default:
      throw new MalformedContentError()
  }
}

const readValue = (reader: ContentReader, openLevels: number): LacreValue => {
  switch (reader.bytes[reader.offset]) {
    case FixedByte.Null:
      reader.offset += 1
      return null
    case FixedByte.False:
      reader.offset += 1
      return false
    case FixedByte.True:
      reader.offset += 1
      return true
    case FixedByte.Float:
      reader.offset += 1
      return readFloat(reader)
    default:
      return readItem(reader, openLevels)
  }
}

export const decodeValues = (content: Uint8Array): readonly LacreValue[] => {
  const reader: ContentReader = { bytes: content, offset: 0 }
  const values: LacreValue[] = []
  while (reader.offset < content.length) {
    values.push(readValue(reader, 0))
  }
  return values
}
