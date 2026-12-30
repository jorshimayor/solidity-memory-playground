// Compare recorded gas for the same function with a memory and a calldata parameter.
import { art } from './art.js'
import { $, capitalize, formatNumber, icon } from './dom.js'
import { highlightSolidity } from './highlight.js'

// Must match the sizes measured in src/benchmark.js, which the page does not bundle.
const ARRAY_SIZES = [1, 3, 8, 32, 64]

// Location, operation, gas and assumption, from the Cancun gas schedule.
const OPCODE_COSTS = [
  ['storage', 'SLOAD', '2,100 / 100', 'First cold read / subsequent warm read of a slot.'],
  ['storage', 'SSTORE', '22,100', 'Cold, clean slot changing from zero to nonzero.'],
  ['memory', 'MLOAD or MSTORE', '3', 'One word within already expanded memory.'],
  ['calldata', 'CALLDATALOAD', '3', 'Load one word from the input.'],
  ['stack', 'ADD', '3', 'One EVM addition, excluding overflow checks.'],
]

let comparison
let size = 8
let optimized = false

export function setComparison(recorded) {
  comparison = recorded
}

const sizeButton = (option) =>
  `<button data-size="${option}" aria-pressed="${size === option}">${option}</button>`

const opcodeRow = ([location, operation, gas, assumption]) =>
  `<tr class="${location}"><td>${capitalize(location)}</td><td>${operation}</td><td>${gas}</td><td>${assumption}</td></tr>`

/** Show only the function, without the license, pragma and contract wrapper. */
function functionSource(source) {
  const lines = source.split('\n').slice(4, -1)
  return lines.map((line) => line.slice(4)).join('\n')
}

function benchmarkHtml(location, measured) {
  const width = (100 * measured[location]) / measured.memory
  return `
    <section class="${location}">
      <div class="bench-title">${art(location)}<h3>${capitalize(location)}</h3><strong>${formatNumber(measured[location])} <small>gas</small></strong></div>
      <div class="bar"><span style="width:${width}%"></span></div>
      <pre>${highlightSolidity(functionSource(comparison.sources[location]))}</pre>
    </section>`
}

export function renderGasPage() {
  const measured = comparison.results[`${optimized}-${size}`]
  const saving = measured.memory - measured.calldata
  $('#gas').innerHTML = `
  <div class="intro"><div><h1>Gas comparison</h1><p>Compare two ways to read the first element of the same external array.</p></div></div>
  <div class="panel experiment">
   <div class="experiment-head"><h2>${icon('ChartNoAxesColumn')}Read one element</h2><span class="tag">${icon('ClipboardCheck')}Measured execution gas</span></div>
   <div class="knobs"><div><span>Array length</span><div class="switch" role="group" aria-label="Array length">${ARRAY_SIZES.map(sizeButton).join('')}</div></div>
    <div><span>Optimizer</span><div class="switch" role="group" aria-label="Optimizer"><button data-opt="off" aria-pressed="${!optimized}">Off</button><button data-opt="on" aria-pressed="${optimized}">On · 200 runs</button></div></div>
    <p class="mono">solc 0.8.30 · Cancun · viaIR off</p>
   </div>
   <div class="benchmark">${['memory', 'calldata'].map((location) => benchmarkHtml(location, measured)).join('')}</div>
   <div class="finding"><h3>Calldata saves ${formatNumber(saving)} gas for ${size === 1 ? 'one element' : `${size} elements`}<span>${((100 * saving) / measured.memory).toFixed(1)}% less</span></h3><p>Both functions return <code>1</code>. The memory version decodes the full array up front. The calldata version reads <code>values[0]</code> directly. Increase the array length and watch how the cost of copying grows.</p></div>
   <details><summary>Measurement method and compiler settings</summary>
   <p>These are recorded local EVM measurements. Two separate contracts use the identical signature <code>first(uint256[])</code> and the same ABI bytes for each pair. Inputs are the integers 1 through the selected length. The selected call contains ${(measured.data.length - 2) / 2} bytes, including its selector.</p>
   <p>Solidity 0.8.30+commit.73712a01, Cancun, viaIR false. Optimization is ${optimized ? 'enabled with 200 runs' : 'disabled'}. Each measurement uses EthereumJS EVM 10.0.0 with a fresh deployment and a separate function call.</p>
   <p>The total includes dispatch, ABI decoding and return encoding. It excludes deployment, transaction base cost, transaction data charges and refunds. Both declarations still require transaction input bytes. A different function, compiler or EVM target can change the savings.</p>
   </details>
  </div>
  <section class="panel costs"><div class="experiment-head"><h2>${icon('Fuel')}Representative opcode costs</h2><span class="tag amber">Illustrative estimates</span></div>
   <p>These examples use the Cancun gas schedule. They isolate individual operations and exclude surrounding Solidity instructions.</p>
   <div class="table-wrap"><table><thead><tr><th>Location</th><th>Operation</th><th>Gas</th><th>Assumption</th></tr></thead><tbody>
   ${OPCODE_COSTS.map(opcodeRow).join('')}</tbody></table></div>
   <p class="fine">Actual costs depend on access history, memory expansion, the original storage value and the instructions the compiler emits. <a href="https://ethereum.org/en/developers/docs/evm/opcodes/" target="_blank" rel="noopener">Opcode reference</a> · <a href="https://eips.ethereum.org/EIPS/eip-2929" target="_blank" rel="noopener">EIP-2929</a></p>
  </section>`
}

/** Apply a changed setting, keeping the details open and the pressed button focused. */
export function updateGasSettings({ size: nextSize, opt }) {
  if (nextSize) size = Number(nextSize)
  if (opt) optimized = opt === 'on'
  const isOpen = $('#gas details').open
  renderGasPage()
  $('#gas details').open = isOpen
  $(nextSize ? `[data-size="${size}"]` : `[data-opt="${opt}"]`).focus({ preventScroll: true })
}
