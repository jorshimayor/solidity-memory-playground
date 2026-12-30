import { annotate } from './annotate.js'
import { execute } from './execute.js'

export { params } from './arguments.js'
export { compile, settings } from './compile.js'

/**
 * Run a compiled function on a fresh EVM and explain each step.
 *
 * @param {ReturnType<typeof import('./compile.js').compile>} unit
 * @param {string[]} args Raw argument text, one entry per parameter.
 */
export async function run(unit, args) {
  return annotate(unit, await execute(unit, args))
}
