// The compiler reports positions as UTF-8 byte offsets, so slice bytes rather than characters.
const encoder = new TextEncoder()
const decoder = new TextDecoder()

const PUSH1 = 0x60
const PUSH32 = 0x7f

/** Parse the `start:length:file` position attached to an AST node. */
export function rangeOf(node) {
  const [start, length] = node.src.split(':').map(Number)
  return { start, end: start + length }
}

/** Look up source text and line numbers for AST nodes. */
export function createSourceReader(source) {
  const bytes = encoder.encode(source)
  return {
    text(node) {
      if (!node) return ''
      const { start, end } = rangeOf(node)
      return decoder.decode(bytes.subarray(start, end))
    },
    line(node) {
      return decoder.decode(bytes.subarray(0, rangeOf(node).start)).split('\n').length
    },
  }
}

/**
 * Map each program counter to its range in Playground.sol.
 *
 * A compressed source map has one entry per instruction, and empty fields repeat the previous
 * value. PUSH data occupies bytecode without being an instruction, so it is skipped.
 *
 * @see https://docs.soliditylang.org/en/v0.8.30/internals/source_mappings.html
 */
export function mapInstructions({ object, sourceMap }) {
  const ranges = new Map()
  const fields = [0, 0, -1]
  let pc = 0
  for (const entry of sourceMap.split(';')) {
    const parts = entry.split(':')
    for (let i = 0; i < fields.length; i++) if (parts[i]) fields[i] = Number(parts[i])
    const [start, length, file] = fields
    if (file === 0) ranges.set(pc, { start, end: start + length })

    const opcode = parseInt(object.slice(pc * 2, pc * 2 + 2), 16)
    const pushBytes = opcode >= PUSH1 && opcode <= PUSH32 ? opcode - PUSH1 + 1 : 0
    pc += 1 + pushBytes
  }
  return ranges
}
