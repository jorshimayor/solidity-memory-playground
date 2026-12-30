# Solidity Memory Playground

Why does changing an array's first element to `99` sometimes leave the function returning `10`?

This interactive companion to *Solidity Storage, Memory And Calldata Under The Hood* lets you follow the answer through a running contract. Edit the Solidity, supply an argument and inspect the storage slots, memory offsets, calldata and stack at each source checkpoint.

**[Open the live playground](https://jorshimayor.github.io/solidity-memory-playground/)**

[Quick start](#run-it-locally) · [Walk through the examples](docs/examples.md) · [Reproduce the gas results](docs/gas.md) · [Explore the implementation](docs/architecture.md)

The playground compiles Solidity 0.8.30 and runs the resulting bytecode in a local Cancun EVM in your browser. You can test a change without a wallet, RPC URL, API key or test ETH.

## Run it locally

Install Node.js 24, npm and Git. If you already have a checkout, start with `npm ci` in the repository root.

```sh
git clone https://github.com/jorshimayor/solidity-memory-playground.git
cd solidity-memory-playground
npm ci
npm run dev
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). `npm ci` installs the pinned dependencies. `npm run dev` builds the static site, records the examples and starts a loopback server. Press Ctrl+C to stop it.

If port 4173 is in use, run `PORT=4174 npm start` after building. In PowerShell, set `$env:PORT = 4174` before running `npm start`. Opening the HTML directly from the filesystem can prevent the browser from loading the worker and trace data.

## Try the same write twice

Choose **Storage to memory** and keep `value` at `99`. The contract starts with `numbers = [10, 20, 30]`.

```solidity
uint256[3] memory temp = numbers;
temp[0] = value;
return numbers[0];
```

Step through the write, then select **Raw**. Storage slot `0` still holds `10`. The first memory word of `temp`, at `0x80` in this build, holds `99`. The function returns `10`.

Now choose **Storage reference**. This version removes `view` because it writes to contract state.

```solidity
uint256[3] storage ref = numbers;
ref[0] = value;
return numbers[0];
```

| After the write | Storage slot 0 | First element seen through the local name | Return value |
| --- | ---: | ---: | ---: |
| Independent memory copy | 10 | 99 | 10 |
| Local storage reference | 99 | 99 | 99 |

Every run starts from a fresh local deployment. The two examples therefore begin with the same stored values.

## Explore the playground

| Control | What it does |
| --- | --- |
| **Example** | Select one of seven editable contracts. Drafts stay available as you switch examples within the current page. |
| **Run code** or **Ctrl/⌘ + Enter** | Compile the current source and replay the call. Pause and resume playback at a checkpoint. |
| **Step** | Move to the next source checkpoint. After an edit, compile and start at function entry. |
| **Execution trace** | Select a segment or use the left and right arrow keys outside the editor to revisit a checkpoint. |
| **Visual** | Follow copies, aliases and changed values. Select a location to inspect its words in decimal and hex. |
| **Raw** | Examine selected EVM words, the program counter and the opcode at the boundary. |
| **Inputs** | Enter array arguments as JSON. A single scalar input appears next to the run controls. |
| **Reset** | Restore the selected example and its default inputs. |
| **Gas comparison** | Compare two compiled functions with the same ABI, changing array length or optimizer settings. |

## What the seven examples teach

| Example | Default input | Returns | What to watch |
| --- | --- | ---: | --- |
| Storage to memory | `99` | 10 | Changing the copy leaves the original intact. |
| Storage reference | `99` | 99 | A local storage name writes to the same state slots. |
| Memory reference | `99` | 99 | Two names point to one memory allocation. |
| Read from calldata | `[10, 20, 30]` | 10 | One element can be read directly from the input. |
| Calldata to memory | `[10, 20, 30]` | 99 | The writable copy changes while the input stays fixed. |
| Stack arithmetic | `7` | 84 | After the value copy, `a` stays 7 while `b` becomes 12. |
| Memory to storage | `[4, 5, 6]` | 4 | The state variable keeps its own copy. |

The stack is an EVM execution structure. Solidity lets you specify `storage`, `memory` and `calldata` for reference types. It has no `stack` location keyword.

## Why calldata helps

An external function that reads only `values[0]` can use a `calldata` parameter to read that element directly. Declaring the array as `memory` makes the ABI decoder prepare a writable copy of the array at entry.

In the included eight-element benchmark, the calldata version used **685 gas** and the memory version used **2,886 gas**. Both returned `1`. Those are local execution measurements using Solidity 0.8.30, Cancun, the legacy code generator and optimization disabled. They exclude transaction and deployment costs.

The comparison page distinguishes recorded call measurements from illustrative costs for individual opcodes. The [benchmark guide](docs/gas.md) includes all 20 measurements, the function under test and the assumptions behind each number.

## Build and verify

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the versions in the lockfile. |
| `npm run build` | Generate `dist/` with HTML, CSS, worker, compiler, fonts, notices and fixtures. |
| `npm start` | Serve the existing build on the local machine. |
| `npm run dev` | Build once and start the server. Rebuild after source changes. |
| `npm test` | Check a previously built site against fresh executions and explicit expected results. |
| `npm run lint` | Check the code with ESLint and Prettier. |
| `npm run format` | Format the code with Prettier. |
| `npm run check` | Lint, build and run the full test suite. |

The source is self-contained apart from npm dependencies. Generated assets are excluded from Git. The [implementation guide](docs/architecture.md) covers compiler loading, trace reconstruction, limits and static hosting. See [Contributing](CONTRIBUTING.md) to add an example or change the engine.

## Scope

This is a learning tool for small, self-contained Solidity functions. Source labels and variable names are inferred from the compiler output. Loops, nested calls, mappings and nested types can require a closer look at the raw words, which are always unsigned. The local EVM resets between runs. These measurements do not predict the fee for a production transaction.

## License

The code in this repository is available under the [MIT License](LICENSE).

The built site also includes third-party software under its own licenses, including the Solidity compiler under GPL-3.0. Those notices are in `/notices.txt` on the site.
