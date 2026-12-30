// Reference text shared by the playground, its dialogs and the reference page.
export const locations = ['storage', 'memory', 'calldata', 'stack']

export const locationInfo = {
  storage: {
    subtitle: 'Persistent',
    summary:
      'Contract state lives in 32-byte slots. A successful state change survives the call. A local storage reference points to existing state, so a write through it updates the contract.',
    detail:
      'A fixed uint256[3] array beginning at slot 0 occupies slots 0, 1 and 2. For a dynamic uint256[] at slot p, the length sits at p and the data starts at keccak256(abi.encode(p)).',
    exampleId: 'storage',
    action: 'Try a storage reference',
  },
  memory: {
    subtitle: 'Temporary',
    summary:
      'Memory is a writable, byte-addressed workspace for one EVM call frame. Moving an array here from storage or calldata creates an independent copy. Assigning one memory array to another name shares the same data.',
    detail:
      'Solidity initially sets the free memory pointer at 0x40 to 0x80. A fixed uint256[3] uses three 32-byte words. A dynamic array also stores its length before the elements.',
    exampleId: 'memory',
    action: 'Try a memory reference',
  },
  calldata: {
    subtitle: 'Read-only',
    summary:
      'Calldata contains the bytes supplied to an external call. A calldata array can be read in place. If a function only needs the first element, it can skip allocating and decoding the entire array in memory.',
    detail:
      'Declaring a reference parameter as memory makes a writable copy at entry. Prefer calldata for a read-only external array, bytes or string where possible. The bytes still cost gas to supply in a transaction, and some later operations require a copy.',
    exampleId: 'calldata',
    action: 'Try a read-only input',
  },
  stack: {
    subtitle: 'Last in, first out',
    summary:
      'The EVM computes with a stack of up to 1,024 words. Each word holds 256 bits. ADD consumes two operands and pushes their sum. Solidity locals can also live here alongside offsets, return destinations and intermediate results.',
    detail:
      'The compiler manages the stack for you. Solidity has no stack keyword. A uint256 assignment copies the value. Changing the new variable leaves the original alone. Compiler settings affect the exact stack layout.',
    exampleId: 'stack',
    action: 'Try stack arithmetic',
  },
}

export const compilerDetails = `<div class="settings-list">
  <p><span>Solidity compiler</span><code>0.8.30+commit.73712a01</code></p>
  <p><span>EVM target</span><b>Cancun</b></p>
  <p><span>Optimizer</span><b>Off</b></p>
  <p><span>viaIR</span><b>False</b></p>
  <p><span>Local execution</span><b>EthereumJS EVM 10.0.0</b></p>
  </div>`

export const measurementDetails = `<p>Gas used is measured from the start of the function call, including the contract dispatcher, argument decoding and any executed instructions. The final step includes return encoding.</p>
  <p>Each run deploys a fresh contract locally, clears the storage access list and calls one function. The measurement excludes deployment, the transaction base fee, input byte charges and gas refunds.</p>
  <p>The built-in snapshots were recorded with the same engine. Run code to compile your version in a worker on this device. No wallet, RPC or onchain transaction is involved.</p>`

export const quickGuide = `<div class="guide-list"><h3>Predict the return value</h3><p>Start with <b>Storage to memory</b>. The array starts at <code>[10, 20, 30]</code>. The example writes <code>99</code> to the first element of a copy. What will <code>numbers[0]</code> return?</p>
 <h3>Follow the highlighted line</h3><p>Choose <b>Step</b> to move one statement at a time or <b>Run code</b> to play the whole trace. Jump back using the trace controls. The reset icon restores the original example.</p>
 <h3>Experiment with the input</h3><p>Edit the value beside the controls, or choose <b>Inputs</b> for arrays. Try <b>Storage reference</b> with the same number. Two names now point to the same slots. Look for the link icon.</p>
 <h3>Inspect a location</h3><p>Select any area to see its words in decimal and hex. Visual mode shows the variable that changed and the top stack words. Raw mode shows more of the actual EVM frame.</p>
 <h3>Write your own example</h3><p>Use one self-contained contract without constructor arguments. The playground calls <code>run</code> or the first public or external function. Press <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd> to compile.</p>
 <p>Short, straight-line examples get the clearest labels. Labels are inferred from source and stack positions. Loops and branches are grouped by top-level statement. Visual mode decodes values by type. Raw mode displays words as unsigned integers at up to 50 source checkpoints. On the final step, RETURN takes an offset and size from the stack. The memory words you see are from just before the call ends. Each deployment and call has a 3 million gas limit.</p></div><div class="modal-actions"><button class="primary" data-try="copy">Open storage to memory</button></div>`
