// Add source-level names and explanations to raw EVM snapshots.
//
// Labels are inferred from the AST, the storage layout and stack positions. The raw words on every
// step stay available, so a missing label never hides what the EVM did.
import { namesOf } from '../field-names.js'
import { params } from './arguments.js'
import {
  memoryFields,
  rawMemoryFields,
  refreshMemoryFields,
  stackField,
  storageFields,
} from './fields.js'
import { describeFrame } from './frame.js'
import { explainCheckpoint, explainEntry, explainResult, explainStatement } from './lessons.js'
import { createSourceReader } from './source.js'
import { MAX_ELEMENTS } from './values.js'

const SELECTOR_HEX_LENGTH = 10

function calldataFields({ abi, fragment }, inputs, call) {
  const args = abi.decodeFunctionData(fragment, call)
  return inputs.map(({ name, type }, index) => {
    const value = args[index]
    const values = Array.isArray(value) ? value.slice(0, MAX_ELEMENTS) : [value]
    return { key: name, name, type, values: values.map(String) }
  })
}

/** Pointers have left the stack by the final step, so reuse the names found just before it. */
const keepAliases = (fields, previous) =>
  fields.map((field, index) => ({
    ...field,
    name: previous[index].name,
    alias: previous[index].alias,
  }))

/** @returns {object} The trace, with `vars`, `title`, `note` and `flow` on every step. */
export function annotate(unit, trace) {
  const { artifact, fragment, source } = unit
  const reader = createSourceReader(source)
  const frame = describeFrame(unit, trace.steps)
  const inputs = params(unit)
  const calldata = calldataFields(unit, inputs, trace.call)
  const selector = BigInt(trace.call.slice(0, SELECTOR_HEX_LENGTH)).toString()
  const steps = []

  const describeFields = (step, isFinal) => {
    const locals = frame.linear && !isFinal ? frame.liveLocals(step.index, step.stack.length) : []
    const previous = steps.at(-1)?.vars
    let storage = storageFields(artifact, step, locals, frame)
    let memory = memoryFields(step, locals, frame, reader)
    if (!frame.linear) memory = rawMemoryFields(step)
    if (frame.linear && isFinal && previous) {
      storage = keepAliases(storage, previous.storage)
      memory = refreshMemoryFields(previous.memory, step)
    }

    const mentioned = frame.namesIn(frame.statements[step.index])
    const markActive = (field) => ({
      ...field,
      active: namesOf(field).some((name) => mentioned.has(name)),
    })
    return {
      storage: storage.map(markActive),
      memory: memory.map(markActive),
      calldata: calldata.map(markActive),
      stack: [stackField({ step, frame, locals, isFinal, selector })],
    }
  }

  for (const [index, snapshot] of trace.steps.entries()) {
    const isFinal = index === trace.steps.length - 1
    const statement = frame.statements[snapshot.index]
    const vars = describeFields(snapshot, isFinal)
    const step = { ...snapshot, vars, flow: '', linear: frame.linear }
    steps.push(step)

    Object.assign(
      step,
      statement
        ? explainStatement(statement, vars, frame, reader)
        : explainEntry(fragment.name, inputs, frame),
    )
    if (isFinal) {
      Object.assign(step, explainResult(trace.returned, statement, steps, frame, reader))
      step.gas = trace.gas
    } else if (statement && !frame.linear) {
      Object.assign(step, explainCheckpoint())
    }
  }

  return { ...trace, steps, fn: fragment.name, inputs, calldata }
}
