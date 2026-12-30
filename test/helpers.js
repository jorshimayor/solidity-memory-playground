import solc from 'solc/soljson.js'
import { compile, run } from '../src/engine/index.js'
import { examples } from '../src/examples.js'
import { hasName } from '../src/field-names.js'

export { solc }

export const exampleById = (id) => examples.find((example) => example.id === id)

/** Compile and run a complete source file. */
export const runSource = (source, args = []) => run(compile(solc, source), args)

/** Run an example, optionally with different arguments or an edited line. */
export function runExample(id, { args, replace } = {}) {
  const example = exampleById(id)
  const source = replace ? example.code.replace(...replace) : example.code
  return runSource(source, args ?? example.args)
}

/** Run the members of a contract, without repeating the license, pragma and wrapper. */
export const runContract = (members, args) =>
  runSource(
    `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;
contract Playground {
${members}
}`,
    args,
  )

/** Find the field that lists `name` among its names. */
export const fieldNamed = (step, location, name) =>
  step.vars[location].find((field) => hasName(field, name))
