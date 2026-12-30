// Build the named fields shown for storage, memory and the stack at one step.
import { joinNames } from '../field-names.js'
import { elementType, locationOf, stackWidth } from './frame.js'
import { decodeWord, MAX_ELEMENTS, readStorage } from './values.js'

const WORD_BYTES = 32

// Words 0 to 3 are scratch space, the free memory pointer and the zero slot. An empty dynamic
// array points at the zero slot.
const ZERO_SLOT_WORD = 3
const FIRST_FREE_WORD = 4
const VISIBLE_STACK_WORDS = 3

export function storageFields({ storageLayout }, step, locals, frame) {
  const pointers = locals.filter((local) => locationOf(local) === 'storage')
  return storageLayout.storage.map((item) => {
    const aliases = pointers
      .filter((local) => step.stack[frame.positionOf(local)] === item.slot)
      .map(({ name }) => name)
    return {
      key: `${item.slot}:${item.offset}`,
      name: joinNames([item.label, ...aliases]),
      type: storageLayout.types[item.type].label,
      ...readStorage(item, storageLayout.types, (slot) => step.storage[slot] ?? '0'),
      slot: item.slot,
      alias: aliases.length > 0,
    }
  })
}

/** Read each array a memory pointer refers to, merging pointers that share an address. */
export function memoryFields(step, locals, frame, reader) {
  const fields = new Map()
  for (const local of locals.filter((item) => locationOf(item) === 'memory')) {
    const offset = step.stack[frame.positionOf(local)]
    const word = Number(offset) / WORD_BYTES
    if (!Number.isInteger(word) || word < ZERO_SLOT_WORD || word >= step.mem.length) {
      continue
    }

    const existing = fields.get(offset)
    if (existing) {
      existing.name = joinNames([existing.name, local.name])
      existing.alias = true
      continue
    }

    const fixedLength = local.typeDescriptions.typeString.match(/\[(\d*)\]/)?.[1]
    const isDynamic = fixedLength === ''
    const length = Number(isDynamic ? step.mem[word] : fixedLength)
    const start = isDynamic ? word + 1 : word
    const element = elementType(local)
    fields.set(offset, {
      key: offset,
      name: local.name,
      offset,
      element,
      values: step.mem
        .slice(start, start + Math.min(length, MAX_ELEMENTS))
        .map((value) => decodeWord(element, value)),
      type: reader.text(local.typeName),
    })
  }
  return [...fields.values()]
}

/** Refresh known arrays at the end of a call, when their pointers have left the stack. */
export function refreshMemoryFields(fields, step) {
  return fields.map((field) => {
    const lengthWords = field.type.endsWith('[]') ? 1 : 0
    const start = Number(field.offset) / WORD_BYTES + lengthWords
    return {
      ...field,
      values: step.mem
        .slice(start, start + field.values.length)
        .map((value) => decodeWord(field.element, value)),
    }
  })
}

/** Unlabelled memory, for functions whose variables cannot be located. */
export function rawMemoryFields(step) {
  if (step.mem.length <= FIRST_FREE_WORD) return []
  const name = 'Words from 0x80'
  const values = step.mem.slice(FIRST_FREE_WORD, FIRST_FREE_WORD + MAX_ELEMENTS)
  return [{ key: name, name, values }]
}

function stackLabel({ step, frame, locals, isFinal, selector }, position, index) {
  if (isFinal && step.op === 'RETURN' && index === 0) return 'offset'
  if (isFinal && step.op === 'RETURN' && index === 1) return 'size'
  if (position === 0 && step.stack[0] === selector) return 'selector'

  const isTraced = frame.linear && !isFinal
  if (isTraced && position === 1) return 'jump'
  if (locals.some((local) => stackWidth(local) === 2 && frame.positionOf(local) + 1 === position)) {
    return 'length'
  }
  const local = locals.find((item) => frame.positionOf(item) === position)
  if (local) return stackWidth(local) === 2 ? 'offset' : local.name
  if (isTraced && frame.returns.some((item) => frame.positionOf(item) === position)) return 'result'
  return index ? `−${index}` : 'top'
}

export function stackField(context) {
  const { step, frame, locals } = context
  const words = step.stack.slice(-VISIBLE_STACK_WORDS).reverse()
  const positions = words.map((_, index) => step.depth - 1 - index)
  return {
    name: 'Top first',
    values: words.map((word, index) => {
      // A named value reads better as its own type. Raw mode keeps the word.
      const local = locals.find(
        (item) => locationOf(item) === 'stack' && frame.positionOf(item) === positions[index],
      )
      return local ? decodeWord(elementType(local), word) : word
    }),
    labels: words.map((_, index) => stackLabel(context, positions[index], index)),
  }
}
