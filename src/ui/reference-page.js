import { art } from './art.js'
import { locationInfo, locations } from './content.js'
import { $, capitalize, icon } from './dom.js'

function locationPanel(location) {
  const { subtitle, summary, detail, exampleId, action } = locationInfo[location]
  return `
    <section class="panel ref ${location}">
      <div class="loc-head">${art(location)}<span><b>${capitalize(location)}</b><small>${subtitle}</small></span></div>
      <p>${summary}</p>
      <p>${detail}</p>
      <button class="outline" data-try="${exampleId}">${icon('CodeXml')}${action}</button>
    </section>`
}

export function renderReferencePage() {
  $('#reference').innerHTML = `
 <div class="intro"><div><h1>Data location reference</h1><p>Three Solidity location keywords and the EVM stack that makes the code run.</p></div></div>
 <div class="references">${locations.map(locationPanel).join('')}</div>
 <section class="panel costs"><h2>${icon('BookMarked')}Copy or reference?</h2><p>For these arrays, follow the destination of the assignment. A local storage alias and a state variable behave differently.</p>
 <div class="table-wrap"><table><thead><tr><th>Assignment</th><th>Behavior</th><th>What changes?</th></tr></thead><tbody>
 <tr><td>Storage to memory</td><td>Copy</td><td>The new memory array can change independently.</td></tr>
 <tr><td>Storage to local storage</td><td>Reference</td><td>Both names point at the same slots.</td></tr>
 <tr><td>Memory to memory</td><td>Reference</td><td>Both names share the memory array.</td></tr>
 <tr><td>Calldata to memory</td><td>Copy</td><td>The new array is writable. The input stays read-only.</td></tr>
 <tr><td>Array to state variable</td><td>Copy</td><td>The destination state receives its own elements.</td></tr>
 <tr><td>Integer to integer</td><td>Value copy</td><td>The two variables hold independent values.</td></tr></tbody></table></div>
 <p class="fine">Read the Solidity 0.8.30 documentation on <a href="https://docs.soliditylang.org/en/v0.8.30/types.html#data-location-and-assignment-behavior" target="_blank" rel="noopener">assignment behavior</a>, <a href="https://docs.soliditylang.org/en/v0.8.30/internals/layout_in_memory.html" target="_blank" rel="noopener">memory layout</a> and <a href="https://docs.soliditylang.org/en/v0.8.30/internals/layout_in_storage.html" target="_blank" rel="noopener">storage layout</a>.</p></section>`
}
