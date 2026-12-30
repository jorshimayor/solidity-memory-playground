// The gas comparison: one function, differing only in where its array parameter lives.
import { compile, run, settings } from './engine/index.js'

export const arraySizes = [1, 3, 8, 32, 64]
export const benchmarkLocations = ['memory', 'calldata']

export const benchmarkSource = (location) => `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

contract Playground {
    function first(uint256[] ${location} values)
        external pure returns (uint256)
    {
        return values[0];
    }
}`

/**
 * Measure every array size with the optimizer on and off.
 *
 * @returns {Promise<{sources: Record<string, string>, results: Record<string, object>}>}
 *   Results are keyed `<optimizer enabled>-<array size>`.
 */
export async function measureComparison(soljson) {
  const sources = Object.fromEntries(
    benchmarkLocations.map((location) => [location, benchmarkSource(location)]),
  )
  const results = {}
  for (const enabled of [true, false]) {
    const options = { ...settings, optimizer: { ...settings.optimizer, enabled } }
    const memory = compile(soljson, sources.memory, options)
    const calldata = compile(soljson, sources.calldata, options)
    for (const size of arraySizes) {
      const args = [JSON.stringify(Array.from({ length: size }, (_, index) => index + 1))]
      const fromMemory = await run(memory, args)
      const fromCalldata = await run(calldata, args)
      if (fromMemory.call !== fromCalldata.call || fromMemory.returned !== fromCalldata.returned) {
        throw Error(`The two contracts disagree for ${size} elements.`)
      }
      results[`${enabled}-${size}`] = {
        memory: fromMemory.gas,
        calldata: fromCalldata.gas,
        data: fromMemory.call,
      }
    }
  }
  return { sources, results }
}
