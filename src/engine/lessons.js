// Explain in words what each statement did to the four data locations.
import { hasName, namesOf } from '../field-names.js'
import { isArray, locationOf } from './frame.js'

const REFERENCE_LOCATIONS = ['memory', 'storage', 'calldata']
const MAX_STATEMENT_LENGTH = 160
const MAX_RETURN_LENGTH = 90
const MAX_EXPRESSION_LENGTH = 100

export const NO_RETURN_VALUE = 'No return value'

export function explainEntry(functionName, inputs, { parameters }) {
  const accepts = (location) =>
    parameters.some(({ storageLocation }) => storageLocation === location)
  const title = `Enter ${functionName}()`

  if (accepts('memory')) {
    return {
      title,
      note: 'The ABI decoder has already copied the array into memory. It can now be modified without changing the call data.',
    }
  }
  if (accepts('calldata')) {
    return {
      title,
      note: 'A calldata parameter gives the function a read-only view of the input. It can read individual elements without allocating a second array in memory.',
    }
  }
  if (inputs.length) {
    const names = inputs.map(({ name }) => name).join(', ')
    return {
      title,
      note: `The call supplies ${names} in ABI-encoded calldata. The EVM sets up the function’s stack before the first statement.`,
    }
  }
  return {
    title,
    note: 'The function call begins with the contract’s initialized storage. Each new call has its own memory and stack.',
  }
}

/** Break a declaration or assignment into its two sides and their data locations. */
function describeAssignment(statement, frame, reader) {
  const declaration = statement.declarations?.[0]
  const target = statement.expression?.leftHandSide
  const value = statement.initialValue ?? statement.expression?.rightHandSide
  const to = declaration ? locationOf(declaration) : frame.locationOf(target)
  const isWholeVariable = target?.nodeType === 'Identifier'

  return {
    target,
    value,
    to,
    from: frame.locationOf(value),
    declares: Boolean(declaration),
    targetText: declaration?.name || reader.text(target),
    valueText: reader.text(value),
    copy: { from: frame.nameOf(value), to: declaration?.name || reader.text(target) },
    // Assigning to a local pointer moves the pointer. Assigning to a state array copies into it.
    movesPointer: isWholeVariable && frame.isLocal(target) && REFERENCE_LOCATIONS.includes(to),
    replacesStateArray: isWholeVariable && to === 'storage' && isArray(target),
  }
}

function explainReferenceTarget({ declares, from, to, targetText, valueText }) {
  if (declares) {
    const effect =
      to === 'calldata'
        ? 'Both views are read-only.'
        : 'A write through either name changes what both names see.'
    return {
      title: `Create a ${to} reference`,
      note: `\`${targetText}\` and \`${valueText}\` refer to the same ${to}. ${effect}`,
    }
  }
  return {
    title: `Point to different ${to}`,
    note: `\`${targetText}\` now refers to the same ${from} as \`${valueText}\`. This changes the reference held on the stack. It copies no elements and writes nothing to ${to}.`,
  }
}

function explainCopyToMemory({ from, targetText, valueText, copy }) {
  const original = from === 'storage' ? 'array in storage' : 'input in calldata'
  return {
    title: from === 'storage' ? 'Storage copied to memory' : 'Calldata copied to memory',
    note: `\`${valueText}\` is copied into \`${targetText}\`. Changing the memory copy leaves the original ${original} unchanged.`,
    flow: `${from}-memory`,
    copy,
  }
}

function explainStateCopy({ from, targetText, valueText, copy }) {
  if (from === 'storage') {
    return {
      title: 'Copy within storage',
      note: `Assigning \`${valueText}\` to the state variable \`${targetText}\` copies its elements into \`${targetText}\`’s own slots. Later changes to one leave the other alone.`,
    }
  }
  return {
    title: 'Copy into storage',
    note: `Assigning \`${valueText}\` to the state variable \`${targetText}\` writes its elements to storage. Later changes to the input leave those slots alone.`,
    flow: `${from}-storage`,
    copy,
  }
}

function explainStackDeclaration({ from, targetText, valueText }) {
  if (from === 'calldata') {
    return {
      title: 'Read directly from calldata',
      note: `The EVM reads \`${valueText}\` into \`${targetText}\` without copying the full input array. This saves work when the function only needs a few elements.`,
    }
  }
  const origin = valueText ? ` from \`${valueText}\`` : ''
  return {
    title: 'Copy a value',
    note: `\`${targetText}\` gets its own value${origin}. Assigning to a local variable later cannot change its source.`,
  }
}

function explainWrite({ to, target }, statementText, fields, frame) {
  const name = frame.nameOf(target)
  if (fields[to].some((field) => field.alias && hasName(field, name))) {
    return {
      title: 'Write through a reference',
      note: `\`${statementText}\` updates ${to}. Every name for this array sees the change.`,
    }
  }
  const effect =
    to === 'memory'
      ? 'This write is local to the call. It leaves storage and calldata unchanged.'
      : 'A successful call commits this change to the contract’s state.'
  return { title: `Update ${to}`, note: `\`${statementText}\` updates ${to}. ${effect}` }
}

export function explainStatement(statement, fields, frame, reader) {
  const assignment = describeAssignment(statement, frame, reader)
  const { declares, movesPointer, replacesStateArray, from, to, value, target } = assignment
  const statementText = reader.text(statement).slice(0, MAX_STATEMENT_LENGTH)
  const setsReference = declares || movesPointer

  if (setsReference && to === 'memory' && ['storage', 'calldata'].includes(from)) {
    return explainCopyToMemory(assignment)
  }
  if (setsReference && to === from && REFERENCE_LOCATIONS.includes(to)) {
    return explainReferenceTarget(assignment)
  }
  if (to === 'memory' && (declares || (movesPointer && value?.nodeType === 'TupleExpression'))) {
    return {
      title: 'Allocate memory',
      note: `The new array \`${assignment.targetText}\` lives in memory for this call. Its elements occupy consecutive 32-byte words.`,
    }
  }
  if (declares && to === 'stack') return explainStackDeclaration(assignment)
  if (replacesStateArray && REFERENCE_LOCATIONS.includes(from)) return explainStateCopy(assignment)
  if (target && ['memory', 'storage'].includes(to)) {
    return explainWrite(assignment, statementText, fields, frame)
  }
  if (to === 'stack') {
    return {
      title: 'Update a local value',
      note: `\`${statementText}\` computes a new value on the stack. Other integer variables keep their own copies.`,
    }
  }
  return {
    title: 'Execute statement',
    note: 'The highlighted statement ran. Inspect the updated words in the raw EVM view.',
  }
}

/** Find a name that shared this data earlier and was then pointed elsewhere. */
function findMovedName(name, field, location, earlierSteps) {
  if (field?.alias) return undefined
  return earlierSteps
    .flatMap((step) => step.vars[location] ?? [])
    .filter((earlier) => earlier.alias && hasName(earlier, name))
    .flatMap(namesOf)
    .find((other) => other !== name && !hasName(field, other))
}

/** Relate a returned expression to the copies and references made earlier in the call. */
function explainReturnedData(expression, steps, frame) {
  const location = frame.locationOf(expression)
  const name = frame.nameOf(expression)
  const field = steps.at(-1).vars[location]?.find((item) => hasName(item, name))
  const wasCopied = (from, to) =>
    steps.some(
      ({ flow, copy }) =>
        flow === `${from}-${to}` && hasName(field, location === from ? copy.from : copy.to),
    )

  const moved = findMovedName(name, field, location, steps.slice(0, -1))
  if (moved) {
    return `\`${moved}\` was pointed at a different array, so writes through \`${moved}\` no longer reach \`${name}\`.`
  }
  if (location === 'storage' && wasCopied('storage', 'memory')) {
    return 'The memory copy has its own words, so changing it leaves the original storage slots intact.'
  }
  if (location === 'storage' && wasCopied('memory', 'storage')) {
    return 'The state variable holds a copy. Later writes to the memory array leave the stored values intact.'
  }
  if (field?.alias) {
    return `Its names share the same ${location} array. A write through one name is visible through every name.`
  }
  if (location === 'memory' && wasCopied('calldata', 'memory')) {
    return 'The memory array can change while the original input remains read-only.'
  }
  if (location === 'memory' && wasCopied('storage', 'memory')) {
    return 'This reads the independent memory copy. The contract keeps its original stored values.'
  }
  const readsCalldata = frame.statements.some(
    ({ initialValue }) => frame.locationOf(initialValue) === 'calldata',
  )
  if (location === 'calldata' || readsCalldata) {
    return 'The function reads from the input directly, avoiding a full array copy. The return value is ABI-encoded in memory.'
  }
  if (expression.nodeType === 'BinaryOperation') {
    return 'The EVM uses operands on the stack, then encodes the result in memory before returning.'
  }
  return undefined
}

export function explainResult(returned, statement, steps, frame, reader) {
  const title =
    returned === NO_RETURN_VALUE
      ? 'Call complete'
      : `Returned ${returned.slice(0, MAX_RETURN_LENGTH)}`
  const ending =
    'Memory and the stack disappear when the call ends. Only successful state writes persist. Each new run here starts with a fresh contract.'
  if (statement?.nodeType !== 'Return') return { title, note: ending }

  const { expression } = statement
  const text = reader.text(expression)
  const detail = frame.linear && expression && explainReturnedData(expression, steps, frame)
  if (detail) return { title, note: `The function returns \`${text}\`. ${detail}` }
  return {
    title,
    note: `The function returns \`${text.slice(0, MAX_EXPRESSION_LENGTH)}\`. ${ending}`,
  }
}

export const explainCheckpoint = () => ({
  title: 'Source checkpoint',
  note: 'This source range has executed. Raw mode shows the EVM words at this checkpoint. Nested control flow is grouped by top-level statement.',
})
