# Seven experiments with Solidity data locations

[Back to the README](../README.md) · [Source contracts](../src/examples.js) · [Gas measurements](gas.md)

For each experiment, predict the return value before selecting **Run code**. Use **Reset** first if you want to start from the entry checkpoint. A highlighted statement describes the work completed at that checkpoint. **Raw** shows the machine state at the boundary.

## 1. Follow a storage copy into memory

Start with **Storage to memory**. Run the example with `99`. The storage array is fixed-length, so its three `uint256` values occupy consecutive slots beginning at slot 0.

| Checkpoint | Storage slots 0, 1, 2 | Memory at 0x80, 0xa0, 0xc0 | Cumulative execution gas |
| --- | --- | --- | ---: |
| Function entry | 10, 20, 30 | No local array yet | 370 |
| `uint256[3] memory temp = numbers` | 10, 20, 30 | 10, 20, 30 | 6,941 |
| `temp[0] = value` | 10, 20, 30 | 99, 20, 30 | 6,996 |
| `return numbers[0]` | 10, 20, 30 | 99, 20, 30 | 7,323 |

The final snapshot is taken at the return boundary. The EVM discards the frame's memory when the call finishes.

**Try it.** Replace `return numbers[0];` with `return temp[0];`. Run with `74`. You should get `74` back while slot 0 stays at `10`. Changing the return expression also changes the bytecode, so the original gas readings no longer apply.

## 2. Write through a storage reference

Choose **Storage reference**. Both `ref` and `numbers` describe the same array. A write through `ref[0]` changes slot 0. The subsequent read of `numbers[0]` returns `99`.

**Try it.** Add `view` after `external` and run again. The compiler flags the assignment because it can modify state. Remove `view` to make the write valid. A local storage reference by itself does not mutate the contract.

## 3. Share a memory allocation

Choose **Memory reference** and step to `uint256[3] memory b = a;`. The two stack entries that represent these memory references hold the same offset. Under these compiler settings both point to `0x80`.

**Try it.** Change `b[0] = value;` to `b[1] = value;`. The original return statement reads `a[0]`, so it still returns `10`. Change the return statement to `return a[1];` and you should get `99`. Both names observe the same underlying write.

## 4. Inspect the ABI input directly

Choose **Read from calldata** with `[10, 20, 30]`. In **Raw**, find the selector and the next five words.

| Byte offset from the start of the call | Meaning | Value |
| --- | --- | --- |
| `0x00` | First four bytes identifying the function | Selector for `run(uint256[])` |
| `0x04` | Offset relative to the start of the argument block | `0x20` |
| `0x24` | Dynamic array length | 3 |
| `0x44` | `values[0]` | 10 |
| `0x64` | `values[1]` | 20 |
| `0x84` | `values[2]` | 30 |

The argument block begins after the selector. Add `0x04` to `0x20` to find the length word at `0x24`. The next 32 bytes hold that length, so the first element starts at `0x44`.

**Try it.** Supply `[]`. Reading index 0 now causes panic `0x32` because the array is empty. Restore `[14, 7, 9]` and the call returns `14`. A read-only parameter still requires bounds checks.

## 5. Make a writable copy of calldata

Choose **Calldata to memory**. The dynamic memory array stores its length before its elements. Inspect `0x80` for the length `3` and `0xa0` for the first element. After the write, `0xa0` contains `99`, while calldata at `0x44` still holds `10`.

**Try it.** Change the write to `values[0] = 99;`. Solidity rejects an attempt to mutate the calldata input. Restore `temp[0] = 99;` and return `values[0]` to observe the unchanged input.

## 6. Separate two integer values on the stack

Choose **Stack arithmetic** with `value = 7`. After `uint256 b = a;`, both locals hold 7. Updating `b` creates a new value of 12. The product `a * b` is 84.

**Try it.** Run with `value = 9`. Before the return, look for 14 and 9 near the top of the stack. The result is 126. The final RETURN instruction consumes a memory offset and size, so the final stack differs from the arithmetic snapshot.

## 7. Write a memory array into state

Choose **Memory to storage** with `[4, 5, 6]`. The ABI decoder prepares a memory array at entry. The assignment `numbers = input;` copies its elements into storage. The next write changes only `input[0]`. The function returns `4`.

**Try it.** Move `input[0] = 99;` above `numbers = input;`. Now the copy includes `99` and the function returns it. The order of the two statements determines which values reach storage.

## Read further

- [Solidity 0.8.30 assignment behavior](https://docs.soliditylang.org/en/v0.8.30/types.html#data-location-and-assignment-behavior)
- [Memory layout](https://docs.soliditylang.org/en/v0.8.30/internals/layout_in_memory.html)
- [Storage layout](https://docs.soliditylang.org/en/v0.8.30/internals/layout_in_storage.html)
- [The contract ABI specification](https://docs.soliditylang.org/en/v0.8.30/abi-spec.html)
