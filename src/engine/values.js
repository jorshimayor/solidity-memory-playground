// Turn 256-bit words into the values their Solidity types describe.
import { keccak256, toBeHex } from 'ethers'

const WORD_BYTES = 32
const ADDRESS_BYTES = 20

/** Words of dynamic data read for one variable. */
export const MAX_DATA_WORDS = 12

/** Elements shown for one variable. */
export const MAX_ELEMENTS = 16

const VALUE_TYPE = /^(u?int\d*|bool|address( payable)?|bytes\d+|enum .+|contract .+)$/
const isValueType = (label) => VALUE_TYPE.test(label)

/** The first slot of a dynamic value's contents: `keccak256(slot)`. */
export const dataSlot = (slot) => BigInt(keccak256(toBeHex(slot, WORD_BYTES)))

/**
 * Length of a `bytes` or `string` from its main slot. The lowest bit is set when the contents live
 * elsewhere, in which case the slot holds `length * 2 + 1`. Otherwise its last byte is `length * 2`.
 */
export function bytesLength(word) {
  const value = BigInt(word)
  return Number(value & 1n ? value >> 1n : (value & 0xffn) >> 1n)
}

/** Cut `size` bytes out of a word, counting `offset` bytes from its right-hand end. */
function extract(word, size, offset = 0) {
  const mask = (1n << BigInt(size * 8)) - 1n
  return (BigInt(word) >> BigInt(offset * 8)) & mask
}

/** Format a right-aligned value that holds only the type's own bytes. */
function format(label, size, value) {
  if (label === 'bool') return String(value !== 0n)
  if (label.startsWith('int')) return String(BigInt.asIntN(size * 8, value))
  if (/^(address|contract|bytes)/.test(label)) return toBeHex(value, size)
  return String(value)
}

/** Decode a memory or stack word, which holds a single value. */
export function decodeWord(label, word) {
  if (label.startsWith('bytes')) {
    // bytesN is the one value type aligned to the left of its word.
    const size = Number(label.slice('bytes'.length))
    return format(label, size, extract(word, size, WORD_BYTES - size))
  }
  if (label.startsWith('address')) return format(label, ADDRESS_BYTES, extract(word, ADDRESS_BYTES))
  return format(label, WORD_BYTES, extract(word, WORD_BYTES))
}

/** Call `read` with `count` consecutive indexes, up to the display limit. */
const takeElements = (count, read) =>
  Array.from({ length: Math.min(count, MAX_ELEMENTS) }, (_, index) => read(index))

function readBytes({ label }, slot, read) {
  const word = BigInt(read(slot))
  const length = bytesLength(word)
  const isLong = (word & 1n) === 1n
  const wordCount = isLong ? Math.min(MAX_DATA_WORDS, Math.ceil(length / WORD_BYTES)) : 1
  const words = Array.from({ length: wordCount }, (_, index) =>
    isLong ? read(dataSlot(slot) + BigInt(index)) : word,
  )
  const hex = words
    .map((item) => toBeHex(item, WORD_BYTES).slice(2))
    .join('')
    .slice(0, length * 2)
  const ellipsis = hex.length < length * 2 ? '…' : ''
  if (label === 'bytes') return { values: [`0x${hex}${ellipsis}`] }

  const bytes = Uint8Array.from(hex.match(/../g) ?? [], (byte) => parseInt(byte, 16))
  return { values: [`"${new TextDecoder().decode(bytes)}${ellipsis}"`] }
}

function readStruct({ members }, slot, types, read) {
  const shown = members.slice(0, MAX_ELEMENTS)
  return {
    labels: shown.map((member) => member.label),
    values: shown.map((member) => {
      const { label, numberOfBytes } = types[member.type]
      const size = Number(numberOfBytes)
      return format(label, size, extract(read(slot + BigInt(member.slot)), size, member.offset))
    }),
  }
}

function readArray({ label, encoding }, element, slot, read) {
  const isDynamic = encoding === 'dynamic_array'
  const start = isDynamic ? dataSlot(slot) : slot
  const length = Number(isDynamic ? read(slot) : label.match(/\[(\d+)\]$/)[1])
  const size = Number(element.numberOfBytes)
  const perSlot = Math.floor(WORD_BYTES / size)
  return {
    values: takeElements(length, (index) => {
      const word = read(start + BigInt(Math.floor(index / perSlot)))
      return format(element.label, size, extract(word, size, (index % perSlot) * size))
    }),
  }
}

/** Nested arrays and structs with nested members stay as whole, labelled words. */
function readWholeWords({ encoding, numberOfBytes }, element, slot, read) {
  const isDynamic = encoding === 'dynamic_array'
  const start = isDynamic ? dataSlot(slot) : slot
  const count = isDynamic
    ? Number(read(slot)) * Math.ceil(Number(element.numberOfBytes) / WORD_BYTES)
    : Math.ceil(Number(numberOfBytes) / WORD_BYTES)
  return {
    labels: takeElements(count, (index) =>
      isDynamic ? `word ${index}` : `slot ${start + BigInt(index)}`,
    ),
    values: takeElements(count, (index) => String(read(start + BigInt(index)))),
  }
}

/**
 * Decode one state variable using the compiler's storage layout.
 *
 * @param {{type: string, slot: string, offset: number}} item
 * @param {Record<string, object>} types
 * @param {(slot: bigint) => string | bigint} read
 * @returns {{values: string[], labels?: string[], empty?: string}}
 * @see https://docs.soliditylang.org/en/v0.8.30/internals/layout_in_storage.html
 */
export function readStorage(item, types, read) {
  const type = types[item.type]
  const slot = BigInt(item.slot)
  const element = types[type.base]

  if (type.encoding === 'mapping') return { values: [], empty: 'Written entries are in Raw' }
  if (type.encoding === 'bytes') return readBytes(type, slot, read)
  if (type.members?.every((member) => isValueType(types[member.type].label))) {
    return readStruct(type, slot, types, read)
  }
  if (element && isValueType(element.label)) return readArray(type, element, slot, read)
  if (isValueType(type.label)) {
    const size = Number(type.numberOfBytes)
    return { values: [format(type.label, size, extract(read(slot), size, item.offset))] }
  }
  return readWholeWords(type, element, slot, read)
}
