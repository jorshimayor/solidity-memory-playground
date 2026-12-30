// Compile and run Solidity away from the page's main thread.
import { compile, params, run } from './engine/index.js'

const MAX_SOURCE_LENGTH = 14_000

let compiled

function loadCompiler() {
  try {
    // Defines `self.Module`, the Emscripten build of solc.
    importScripts('./compiler.js')
  } catch {
    throw Error('The compiler could not be downloaded. Check your connection and run again.')
  }
}

async function handle({ source, args, signature }, reportPhase) {
  if (source.length > MAX_SOURCE_LENGTH) {
    throw Error('Keep Playground.sol under 14,000 characters.')
  }
  if (!self.Module) {
    reportPhase('loading')
    loadCompiler()
  }
  reportPhase('running')

  if (compiled?.source !== source) compiled = compile(self.Module, source)
  const inputs = params(compiled)
  const inputsChanged = inputs.length > 0 && signature !== JSON.stringify(inputs)
  return inputsChanged ? { inputs } : { trace: await run(compiled, args) }
}

self.onmessage = async ({ data: { id, ...request } }) => {
  try {
    postMessage({ id, ...(await handle(request, (phase) => postMessage({ id, phase }))) })
  } catch (error) {
    postMessage({ id, error: error.message || String(error) })
  }
}
