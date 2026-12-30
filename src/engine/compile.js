import { Interface } from 'ethers'

const FILE_NAME = 'Playground.sol'
const CONTRACT_NAME = 'Playground'
const ENTRY_POINT = 'run'

export const settings = {
  evmVersion: 'cancun',
  optimizer: { enabled: false, runs: 200 },
  viaIR: false,
}

const outputSelection = {
  '*': {
    '': ['ast'],
    '*': [
      'abi',
      'storageLayout',
      'evm.bytecode.object',
      'evm.deployedBytecode.object',
      'evm.deployedBytecode.sourceMap',
    ],
  },
}

/** Call the Emscripten build of solc directly, so Node.js and the worker share one path. */
function compileStandardJson(soljson, input) {
  const solidityCompile = soljson.cwrap('solidity_compile', 'string', [
    'string',
    'number',
    'number',
  ])
  const output = JSON.parse(solidityCompile(JSON.stringify(input), 0, 0))
  soljson._solidity_reset()
  return output
}

function selectContract(output) {
  const contracts = output.contracts?.[FILE_NAME] ?? {}
  const isDeployable = (name) => Boolean(contracts[name]?.evm.bytecode.object)
  const name = contracts[CONTRACT_NAME] ? CONTRACT_NAME : Object.keys(contracts).find(isDeployable)
  if (!isDeployable(name)) throw Error('Provide one deployable contract in Playground.sol.')
  return { name, artifact: contracts[name] }
}

function selectFunction(contractNode) {
  const callable = contractNode.nodes.filter(
    (node) =>
      node.nodeType === 'FunctionDefinition' &&
      node.kind === 'function' &&
      ['public', 'external'].includes(node.visibility),
  )
  const selected = callable.find((node) => node.name === ENTRY_POINT) ?? callable[0]
  if (!selected) {
    throw Error(
      'Add a public or external function, for example function run() external pure returns (uint256) { return 1; }',
    )
  }
  return selected
}

/**
 * Compile one source file and choose the function the playground will call.
 *
 * @param {object} soljson The Emscripten compiler module.
 * @param {string} source
 * @param {typeof settings} [options]
 */
export function compile(soljson, source, options = settings) {
  const output = compileStandardJson(soljson, {
    language: 'Solidity',
    sources: { [FILE_NAME]: { content: source } },
    settings: { ...options, outputSelection },
  })

  const errors = output.errors?.filter(({ severity }) => severity === 'error') ?? []
  if (errors.length) {
    const messages = errors.slice(0, 3).map(({ formattedMessage }) => formattedMessage)
    throw Error(messages.join('\n'))
  }

  const { name, artifact } = selectContract(output)
  const contractNode = output.sources[FILE_NAME].ast.nodes.find(
    (node) => node.nodeType === 'ContractDefinition' && node.name === name,
  )
  const functionNode = selectFunction(contractNode)
  const abi = new Interface(artifact.abi)
  if (abi.deploy.inputs.length) {
    throw Error(
      'Use a contract without constructor parameters. You can set initial values directly on state variables.',
    )
  }

  return {
    source,
    artifact,
    abi,
    functionNode,
    fragment: abi.getFunction('0x' + functionNode.functionSelector),
  }
}
