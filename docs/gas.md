# Reproducing the gas comparison

[Back to the README](../README.md) · [Measurement code](../src/benchmark.js) · [EVM runner](../src/engine/execute.js) · [Assertions](../test/build.test.js)

## The question

An external function receives an array of integers and returns only the first element. How much execution gas does the function spend when the parameter is declared `memory` versus `calldata`?

The build compiles two separate contracts. Both expose the same ABI function, `first(uint256[])`, so the selector and argument bytes match. The only difference in the source is the location keyword in the parameter declaration.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

contract Playground {
    function first(uint256[] calldata values)
        external pure returns (uint256)
    {
        return values[0];
    }
}
```

For the other version, replace `calldata` with `memory`. Do not put both versions in one contract. They share the same external signature.

## Fixed settings

| Setting | Value |
| --- | --- |
| Compiler | `solc 0.8.30+commit.73712a01` via solc-js |
| EVM target and execution rules | Cancun |
| Runtime | `@ethereumjs/evm` 10.0.0 |
| Code generation | `viaIR: false` |
| Optimizer | Disabled for the playground. The comparison also runs with optimization enabled at 200 runs. |
| Input values | Consecutive integers from 1 through the selected length |
| Runs in the matrix | Two parameter locations × two optimizer modes × five lengths |
| Gas accounting | `execResult.executionGasUsed` for one fresh function call |

## Measured execution gas

The four result columns below contain recorded EVM measurements. Each pair returned `1`. The byte count includes the 4-byte selector, 32-byte offset, 32-byte length and 32 bytes per array element.

| Elements | Input bytes | Memory, off | Calldata, off | Memory, 200 runs | Calldata, 200 runs |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 100 | 1,304 | 685 | 687 | 476 |
| 3 | 164 | 1,756 | 685 | 849 | 476 |
| 8 | 324 | 2,886 | 685 | 1,254 | 476 |
| 32 | 1,092 | 8,312 | 685 | 3,200 | 476 |
| 64 | 2,116 | 15,551 | 685 | 5,799 | 476 |

With eight words and optimization disabled, the difference is `2,886 − 685 = 2,201` gas, or approximately 76.3% of the memory version's execution cost.

For this function, the calldata version reads a single element in place. The memory version decodes the whole input array into the frame's memory. Copying more elements and expanding memory both add work. A function that loops over every element, hashes a buffer or builds a new array has a different cost profile.

The repeated calldata values apply only to this first-element experiment. Sending a longer input in a transaction still changes the transaction's intrinsic data cost.

## What the counter includes

Each measurement deploys a contract in an isolated EVM. The engine clears the access journal and original storage cache, marks the destination account warm and executes the function call. The result includes function dispatch, ABI checks and decoding, the function body and return encoding.

Deployment gas, the transaction base charge, transaction input byte charges, gas price and gas refunds are outside the reported execution figure. This comparison measures work in gas units. It cannot determine a transaction's price in ETH.

The **Execution trace** uses cumulative gas. Subtract adjacent checkpoints to find the cost between them. For the default storage copy, `6,996 − 6,941 = 55` gas covers the instructions around the element write, including bounds checks and stack operations.

## Illustrative opcode costs

These examples use the Cancun gas schedule. They isolate a single operation under the stated conditions. They are separate from the measured function calls above.

| Instruction | Representative gas | Conditions |
| --- | ---: | --- |
| `SLOAD` | 2,100 | Cold storage slot |
| `SLOAD` | 100 | Warm storage slot |
| `SSTORE` | 22,100 | First cold access, clean slot, original and current value zero, new value nonzero |
| `MLOAD` or `MSTORE` | 3 | Memory already expanded to cover the word |
| `CALLDATALOAD` | 3 | One input word |
| `ADD` | 3 | EVM addition alone, excluding Solidity overflow checks |

Storage pricing depends on access history and original, current and new values. Memory expansion is charged separately. The 22,100 example combines a 20,000 write cost with a 2,100 cold slot surcharge.

## Run the measurements again

```sh
npm ci
npm run check
```

The build writes `dist/fixtures.json`. Its `comparison.sources` field contains the exact Solidity contracts. Each entry in `comparison.results` includes `memory`, `calldata` and the ABI-encoded `data`. The key `false-8` means optimization disabled and eight elements.

```sh
node -e "console.table(require('./dist/fixtures.json').comparison.results['false-8'])"
```

The test suite compiles each variant, checks identical call bytes, verifies both returns, compares the gas with the generated fixtures and checks which version uses less gas in these five cases. When changing compiler or EVM versions, keep the old result table for comparison and regenerate it before documenting any new number.

## References

- [Solidity compiler settings](https://docs.soliditylang.org/en/v0.8.30/using-the-compiler.html#compiler-input-and-output-json-description)
- [Ethereum opcode reference](https://ethereum.org/en/developers/docs/evm/opcodes/)
- [EIP-2200 on SSTORE metering](https://eips.ethereum.org/EIPS/eip-2200)
- [EIP-2929 on cold and warm state access](https://eips.ethereum.org/EIPS/eip-2929)
