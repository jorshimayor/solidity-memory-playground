import { Common, Hardfork, Mainnet } from '@ethereumjs/common'
import { createEVM } from '@ethereumjs/evm'
import { getBytes, hexlify, toBeHex } from 'ethers'
import { encodeCall } from './arguments.js'
import { createSourceReader, mapInstructions, rangeOf } from './source.js'
import { bytesLength, dataSlot, MAX_DATA_WORDS } from './values.js'

const GAS_LIMIT = 3_000_000n
const WORD_BYTES = 32
const MAX_STEPS = 50
const MAX_MEMORY_BYTES = 2048
const MAX_STACK_WORDS = 32
const MAX_TRACKED_SLOTS = 96
const MAX_INLINE_SLOTS = 16

// https://docs.soliditylang.org/en/v0.8.30/control-structures.html#panic-via-assert-and-error-via-require
const PANIC_REASONS = {
  0x01: 'An assertion failed.',
  0x11: 'Arithmetic overflow or underflow.',
  0x12: 'Division or modulo by zero.',
  0x31: 'Cannot pop from an empty array.',
  0x32: 'Array index out of bounds. Check the index and input length.',
}

const wordToDecimal = (hex) => (hex === '0x' ? '0' : BigInt(hex).toString())

function describeRevert(data, abi) {
  const error = abi.parseError(data)
  if (!error) return undefined
  if (error.name !== 'Panic') return `${error.name}(${error.args.join(', ')})`
  const code = Number(error.args[0])
  return `Panic (0x${code.toString(16)}). ${PANIC_REASONS[code] ?? ''}`
}

function assertSucceeded({ exceptionError, returnValue }, abi) {
  if (!exceptionError) return
  let reason
  try {
    reason = describeRevert(returnValue, abi)
  } catch {
    // Data that matches no known error still leaves the EVM's own reason below.
  }
  throw Error('EVM execution failed. ' + (reason ?? exceptionError.error))
}

async function deploy({ artifact, abi }) {
  const common = new Common({ chain: Mainnet, hardfork: Hardfork.Cancun })
  const evm = await createEVM({ common })
  const { execResult, createdAddress } = await evm.runCall({
    data: getBytes('0x' + artifact.evm.bytecode.object),
    gasLimit: GAS_LIMIT,
  })
  assertSucceeded(execResult, abi)

  // Start the call as a new transaction would: cold slots, fresh original values, warm target.
  evm.journal.cleanJournal()
  evm.stateManager.originalStorageCache.clear()
  evm.journal.addWarmedAddress(createdAddress.bytes)
  return { evm, address: createdAddress }
}

/** Read the slots the storage layout names, including the contents of short dynamic values. */
async function readInitialStorage({ evm, address }, { storage: items, types }) {
  const slots = {}
  const load = async (slot) => {
    const key = slot.toString()
    if (Object.keys(slots).length >= MAX_TRACKED_SLOTS && !(key in slots)) return
    const value = await evm.stateManager.getStorage(address, getBytes(toBeHex(slot, WORD_BYTES)))
    slots[key] = wordToDecimal(hexlify(value))
  }
  const loadRange = async (first, count) => {
    for (let i = 0; i < count; i++) await load(first + BigInt(i))
  }

  for (const { type, slot } of items) {
    const { encoding, numberOfBytes } = types[type]
    const inlineSlots = Math.ceil(Number(numberOfBytes) / WORD_BYTES)
    await loadRange(BigInt(slot), Math.min(MAX_INLINE_SLOTS, inlineSlots))

    const head = slots[slot] ?? '0'
    if (encoding === 'dynamic_array') {
      await loadRange(dataSlot(slot), Math.min(Number(head), MAX_DATA_WORDS))
    }
    const isLongBytes = encoding === 'bytes' && (BigInt(head) & 1n) === 1n
    if (isLongBytes) {
      const dataWords = Math.ceil(bytesLength(head) / WORD_BYTES)
      await loadRange(dataSlot(slot), Math.min(MAX_DATA_WORDS, dataWords))
    }
  }
  return slots
}

function readMemory(memory) {
  const words = []
  for (let offset = 0; offset < Math.min(MAX_MEMORY_BYTES, memory.length); offset += WORD_BYTES) {
    words.push(wordToDecimal(hexlify(memory.subarray(offset, offset + WORD_BYTES))))
  }
  return words
}

/**
 * Record one snapshot each time execution moves to another top-level statement.
 *
 * A snapshot taken on entering statement `n + 1` shows the result of statement `n`. The final one
 * is taken at RETURN or STOP, while the call's memory and stack still exist.
 */
function recordSteps(evm, { artifact, source, functionNode }, storage) {
  const reader = createSourceReader(source)
  const instructionRanges = mapInstructions(artifact.evm.deployedBytecode)
  const statements = functionNode.body.statements
  const statementRanges = statements.map(rangeOf)
  const functionStart = rangeOf(functionNode).start
  const recorded = { steps: [], entry: undefined, exit: undefined }
  let current = -1

  const snapshot = (event, index) => ({
    index,
    line: reader.line(statements[index] ?? functionNode),
    gas: Number(GAS_LIMIT - event.gasLeft),
    pc: event.pc,
    op: event.opcode.name,
    stack: event.stack.slice(-MAX_STACK_WORDS).map(String),
    mem: readMemory(event.memory),
    storage: { ...storage },
    depth: event.stack.length,
    memSize: event.memory.length,
  })

  evm.events.on('step', (event) => {
    // Only the outer call is shown. Nested calls have a depth above zero.
    if (event.depth) return
    const opcode = event.opcode.name
    const range = instructionRanges.get(event.pc)
    const statement = range
      ? statementRanges.findIndex(({ start, end }) => range.start >= start && range.end <= end)
      : -1

    if (statement !== -1 && statement !== current && recorded.steps.length < MAX_STEPS) {
      recorded.steps.push(snapshot(event, current))
      current = statement
    }
    if (!recorded.steps.length && opcode === 'JUMPDEST' && range?.start === functionStart) {
      recorded.entry = snapshot(event, -1)
    }
    if (opcode === 'SSTORE' && event.stack.length >= 2) {
      const [value, slot] = event.stack.slice(-2).map(String)
      if (Object.keys(storage).length < MAX_TRACKED_SLOTS || slot in storage) storage[slot] = value
    }
    if (opcode === 'RETURN' || opcode === 'STOP') recorded.exit = snapshot(event, current)
  })
  return recorded
}

const formatValue = (value) =>
  Array.isArray(value) ? `[${value.map(formatValue).join(', ')}]` : String(value)

/** Deploy to a fresh EVM, call the entry point and collect raw snapshots. */
export async function execute(unit, args) {
  const { artifact, abi, fragment } = unit
  const call = encodeCall(unit, args)
  const { evm, address } = await deploy(unit)
  const storage = await readInitialStorage({ evm, address }, artifact.storageLayout)
  const recorded = recordSteps(evm, unit, storage)

  const { execResult } = await evm.runCall({
    to: address,
    data: getBytes(call),
    gasLimit: GAS_LIMIT,
  })
  assertSucceeded(execResult, abi)

  const steps = recorded.steps.length ? recorded.steps : [recorded.entry]
  const trace = [...steps, recorded.exit].filter(Boolean)
  if (!trace.length) {
    throw Error('No statement trace available. Try a simpler function with a return value.')
  }

  const output = abi.decodeFunctionResult(fragment, execResult.returnValue)
  return {
    gas: Number(execResult.executionGasUsed),
    returned: output.length ? output.map(formatValue).join(', ') : 'No return value',
    steps: trace,
    call,
  }
}
