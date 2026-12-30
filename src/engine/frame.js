// Describe where a function keeps its variables, using the AST and the compiler's stack layout.

// Stack positions 0 and 1 hold the function selector and the return destination.
const FIRST_LOCAL_POSITION = 2

const TRACEABLE_STATEMENTS = ['VariableDeclarationStatement', 'ExpressionStatement', 'Return']
const ELEMENT_TYPE = /^(u?int\d*|bool|address|bytes\d+)/
const TRACEABLE_TYPE = /^(u?int\d*|bool|address|bytes\d+)(\[\d*\])?( |$)/
const DYNAMIC_TYPE = /(\[\]|bytes|string)( |$)/

const typeOf = (node) => node.typeDescriptions.typeString

export const isArray = (node) => typeOf(node).includes('[')
export const elementType = (declaration) => typeOf(declaration).match(ELEMENT_TYPE)?.[1]
export const declarationsIn = (statements) =>
  statements.flatMap((statement) => (statement.declarations ?? []).filter(Boolean))

/** Where a local lives. The AST calls the location of a value type "default". */
export const locationOf = ({ storageLocation }) =>
  storageLocation === 'default' ? 'stack' : storageLocation

/** A dynamic calldata reference takes two stack words: its offset and its length. */
export const stackWidth = (declaration) =>
  declaration.storageLocation === 'calldata' && DYNAMIC_TYPE.test(typeOf(declaration)) ? 2 : 1

/** Follow `a[i][j]` down to the declaration of `a`. */
const declarationId = (expression) =>
  expression?.baseExpression
    ? declarationId(expression.baseExpression)
    : expression?.referencedDeclaration

/**
 * Stack positions are only predictable for short functions without branches, loops or modifiers.
 * Anything else keeps its raw words and skips the source-level labels.
 */
function isStraightLine(functionNode, locals, steps) {
  const { statements } = functionNode.body
  return (
    statements.length > 0 &&
    functionNode.modifiers.length === 0 &&
    statements.every(({ nodeType }) => TRACEABLE_STATEMENTS.includes(nodeType)) &&
    statements.every(({ declarations }) => !declarations || declarations.length === 1) &&
    locals.every((local) => TRACEABLE_TYPE.test(typeOf(local))) &&
    steps.length === statements.length + 1 &&
    steps.every((step, index) => step.index === index - 1)
  )
}

function assignPositions(locals) {
  const positions = new Map()
  let next = FIRST_LOCAL_POSITION
  for (const local of locals) {
    positions.set(local.id, next)
    next += stackWidth(local)
  }
  return positions
}

/** Collect the facts about a function that every step needs. */
export function describeFrame({ functionNode, artifact }, steps) {
  const { statements } = functionNode.body
  const parameters = functionNode.parameters.parameters
  const returns = functionNode.returnParameters.parameters
  const locals = [...parameters, ...returns, ...declarationsIn(statements)]
  const stateVariables = artifact.storageLayout.storage

  const localIds = new Set(locals.map(({ id }) => id))
  const positions = assignPositions(locals)
  const names = new Map([
    ...stateVariables.map(({ astId, label }) => [astId, label]),
    ...locals.map(({ id, name }) => [id, name]),
  ])
  const locations = new Map([
    ...stateVariables.map(({ astId }) => [astId, 'storage']),
    ...locals.map((local) => [local.id, locationOf(local)]),
  ])

  return {
    parameters,
    returns,
    statements,
    linear: isStraightLine(functionNode, locals, steps),
    positionOf: ({ id }) => positions.get(id),
    isLocal: (expression) => localIds.has(declarationId(expression)),
    nameOf: (expression) => names.get(declarationId(expression)),
    locationOf: (expression) => locations.get(declarationId(expression)),

    /** Locals that hold a value once the statement at `index` has run. */
    liveLocals(index, stackSize) {
      return [...parameters, ...declarationsIn(statements.slice(0, index + 1))].filter(
        ({ id, name }) => name && positions.get(id) < stackSize,
      )
    },

    /** Names of every variable a statement declares or uses. */
    namesIn(statement) {
      const found = new Set()
      const visit = (node) => {
        if (!node || typeof node !== 'object') return
        if (node.nodeType === 'VariableDeclaration') found.add(node.name)
        if (node.nodeType === 'Identifier' && names.has(node.referencedDeclaration)) {
          found.add(names.get(node.referencedDeclaration))
        }
        Object.values(node).forEach(visit)
      }
      visit(statement)
      return found
    },
  }
}
