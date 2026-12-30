// Integers this long can exceed Number.MAX_SAFE_INTEGER, so JSON must see them as strings.
const LONG_INTEGER = /(?<!["\w])(-?[0-9]{16,})(?=\s*[,\]])/g

const MAX_CALL_BYTES = 4096

/** List the entry point's parameters, naming any the source leaves unnamed. */
export function params({ fragment }) {
  return fragment.inputs.map(({ name, type }, index) => ({ name: name || 'arg' + index, type }))
}

function parseArgument(text, { name, type, baseType }) {
  const value = text.trim()
  if (baseType === 'array' || baseType === 'tuple') {
    try {
      return JSON.parse(value.replace(LONG_INTEGER, '"$1"'))
    } catch {
      throw Error(`Enter ${name} as a JSON array such as [10, 20, 30].`)
    }
  }
  if (type === 'bool') {
    if (!['true', 'false'].includes(value)) throw Error(`Use true or false for ${name}.`)
    return value === 'true'
  }
  if (!value && type !== 'string') throw Error(`Enter a value for ${name || type}.`)
  return value
}

/** ABI-encode a call from the text a user typed for each parameter. */
export function encodeCall({ abi, fragment }, args) {
  const values = fragment.inputs.map((input, index) => parseArgument(args[index] || '', input))
  let call
  try {
    call = abi.encodeFunctionData(fragment, values)
  } catch (error) {
    throw Error('Check your function inputs. ' + (error.shortMessage || error.message), {
      cause: error,
    })
  }
  if ((call.length - 2) / 2 > MAX_CALL_BYTES) {
    throw Error('Keep the encoded call below 4 KiB for this playground.')
  }
  return call
}
