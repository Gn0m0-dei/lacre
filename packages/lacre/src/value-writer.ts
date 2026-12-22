import { LACRE } from './lacre.config.js'
import {
  type ContentWriter,
  type EncodedField,
  FixedByte,
  type ListRecognizer,
  MajorType,
  type Place,
  type PrototypeReader,
  type SealableEntry,
  type SealableObject,
  type SealableValue,
} from './lacre.model.js'
import { compareKeys, isUuidText, viewOf } from './value.js'

const { messages } = LACRE.value

const textEncoder = new TextEncoder()

const lists: ListRecognizer = Array

const prototypes: PrototypeReader = Object

const rootPlace: Place = () => ''

const messageAt = (place: Place, problem: string) => {
  const path = place()
  const subject = path ? `${LACRE.value.root} at ${path}` : LACRE.value.root
  return `lacre: ${subject} ${problem}`
}

const itemPlace = (place: Place, index: number) => {
  const itemOf: Place = () => `${place()}[${index}]`
  return itemOf
}

const fieldPlace = (place: Place, key: string) => {
  const fieldOf: Place = () => {
    const path = place()
    const name = key.replace(LACRE.value.longKey, LACRE.value.shortenedKey)
    if (!LACRE.value.fieldName.test(name)) {
      return `${path}[${JSON.stringify(name)}]`
    }
    return path ? `${path}.${name}` : name
  }
  return fieldOf
}

const reserve = (writer: ContentWriter, length: number) => {
  const start = writer.length
  const end = start + length
  if (end > writer.bytes.length) {
    const grown = new Uint8Array(Math.max(end, writer.bytes.length * LACRE.value.capacityGrowth))
    grown.set(writer.bytes)
    writer.bytes = grown
  }
  writer.length = end
  return start
}

const writeBytes = (writer: ContentWriter, bytes: ArrayLike<number>) => {
  const start = reserve(writer, bytes.length)
  writer.bytes.set(bytes, start)
}

const bigEndian = (value: number, length: number) =>
  Array.from(
    { length },
    (_entry, index) =>
      Math.floor(value / LACRE.value.byteBase ** (length - 1 - index)) % LACRE.value.byteBase,
  )

const writeHead = (writer: ContentWriter, major: MajorType, argument: number) => {
  const majorBits = major << LACRE.value.majorShift
  const form = LACRE.value.argumentForms.findLast(({ minimum }) => argument >= minimum)
  writeBytes(
    writer,
    form ? [majorBits | form.info, ...bigEndian(argument, form.length)] : [majorBits | argument],
  )
}

const writeNumber = (writer: ContentWriter, value: number, place: Place) => {
  if (!Number.isFinite(value)) {
    throw new RangeError(messageAt(place, messages.finite))
  }
  if (!Number.isSafeInteger(value)) {
    writeBytes(writer, [FixedByte.Float])
    const start = reserve(writer, LACRE.value.floatLength)
    viewOf(writer.bytes).setFloat64(start, value)
    return
  }
  if (value < 0) {
    writeHead(writer, MajorType.Negative, -1 - value)
    return
  }
  writeHead(writer, MajorType.Unsigned, value)
}

const writeUuid = (writer: ContentWriter, text: string) => {
  const { tag, length, hyphen, digitsPerByte, radix } = LACRE.uuid
  const digits = text.replaceAll(hyphen, '')
  writeHead(writer, MajorType.Tag, tag)
  writeHead(writer, MajorType.Bytes, length)
  writeBytes(
    writer,
    Array.from({ length }, (_entry, index) => {
      const start = index * digitsPerByte
      return Number.parseInt(digits.slice(start, start + digitsPerByte), radix)
    }),
  )
}

const writeTextBytes = (writer: ContentWriter, bytes: Uint8Array) => {
  writeHead(writer, MajorType.Text, bytes.length)
  writeBytes(writer, bytes)
}

const writeText = (writer: ContentWriter, text: string, place: Place) => {
  if (LACRE.value.loneSurrogate.test(text)) {
    throw new RangeError(messageAt(place, messages.text))
  }
  if (isUuidText(text)) {
    writeUuid(writer, text)
    return
  }
  writeTextBytes(writer, textEncoder.encode(text))
}

const writeList = (
  writer: ContentWriter,
  list: readonly SealableValue[],
  place: Place,
  level: number,
) => {
  const absentIndex = list.findIndex((item) => item === undefined)
  if (absentIndex >= 0) {
    throw new TypeError(messageAt(itemPlace(place, absentIndex), messages.type))
  }
  const items = Array.from(list)
  writeHead(writer, MajorType.List, items.length)
  items.forEach((item, index) => {
    writeValue(writer, item, itemPlace(place, index), level)
  })
}

const isPlainObject = (value: SealableObject) => {
  const prototype = prototypes.getPrototypeOf(value)
  return (
    prototype === null ||
    (prototypes.getPrototypeOf(prototype) === null &&
      Object.hasOwn(prototype, LACRE.value.basePrototypeMethod))
  )
}

const presentEntries = (value: SealableObject) =>
  Object.entries(value).flatMap(([key, field]) => {
    const entries: SealableEntry[] = field === undefined ? [] : [[key, field]]
    return entries
  })

const encodeField = ([key, value]: SealableEntry, place: Place) => {
  if (LACRE.value.loneSurrogate.test(key)) {
    throw new RangeError(messageAt(place, messages.malformedKey))
  }
  const field: EncodedField = { key, keyBytes: textEncoder.encode(key), value }
  return field
}

const writeObject = (writer: ContentWriter, value: SealableObject, place: Place, level: number) => {
  if (!isPlainObject(value)) {
    throw new TypeError(messageAt(place, messages.type))
  }
  if (Object.getOwnPropertySymbols(value).length) {
    throw new TypeError(messageAt(place, messages.symbolKey))
  }
  const fields = presentEntries(value)
    .map((entry) => encodeField(entry, place))
    .toSorted((left, right) => compareKeys(left.keyBytes, right.keyBytes))
  writeHead(writer, MajorType.Object, fields.length)
  fields.forEach((field) => {
    writeTextBytes(writer, field.keyBytes)
    writeValue(writer, field.value, fieldPlace(place, field.key), level)
  })
}

const writeNested = (
  writer: ContentWriter,
  value: readonly SealableValue[] | SealableObject,
  place: Place,
  level: number,
) => {
  if (level > LACRE.value.maxLevels) {
    throw new RangeError(messageAt(place, messages.levels))
  }
  if (lists.isArray(value)) {
    writeList(writer, value, place, level)
    return
  }
  writeObject(writer, value, place, level)
}

const writeValue = (
  writer: ContentWriter,
  value: SealableValue,
  place: Place,
  openLevels: number,
) => {
  if (value === null) {
    writeBytes(writer, [FixedByte.Null])
    return
  }
  switch (typeof value) {
    case 'boolean':
      writeBytes(writer, [value ? FixedByte.True : FixedByte.False])
      return
    case 'number':
      writeNumber(writer, value, place)
      return
    case 'string':
      writeText(writer, value, place)
      return
    case 'object':
      writeNested(writer, value, place, openLevels + 1)
      return
    default:
      throw new TypeError(messageAt(place, messages.type))
  }
}

export const encodeValue = (value: SealableValue): Uint8Array<ArrayBuffer> => {
  const writer: ContentWriter = {
    bytes: new Uint8Array(LACRE.value.initialCapacity),
    length: 0,
  }
  writeValue(writer, value, rootPlace, 0)
  return writer.bytes.slice(0, writer.length)
}
