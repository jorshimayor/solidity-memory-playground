# How the playground works

[Back to the README](../README.md) · [Example walkthroughs](examples.md) · [Benchmark design](gas.md)

The project builds a static website. Node.js runs the build, tests and optional local server. The browser handles compilation and execution after the page loads.

## Two paths through the same engine

```mermaid
flowchart TD
    A["Built-in contracts"] --> B["Build script"]
    B --> C["Recorded traces and gas measurements"]
    C --> D["Editor and visualizer"]
    D --> E["Edited source and arguments"]
    E --> F["Browser worker"]
    F --> G["Solidity compiler"]
    G --> H["Local EVM"]
    H --> I["Source checkpoints and raw words"]
    I --> D
```

The build records the seven examples so the first page can show a working trace without downloading the full compiler. Selecting a built-in example loads its recorded data. **Run code** loads the compiler in a dedicated worker on first use and executes the current source. Both paths use [the same engine](../src/engine.js).

## Source map

| File | Responsibility |
| --- | --- |
| [public/index.html](../public/index.html) | Page structure, editor, controls, visualizer and dialogs |
| [public/style.css](../public/style.css) | Responsive layout, themes and editor overlays |
| [src/app.js](../src/app.js) | Highlighting, drafts, input handling, playback, diagrams and gas comparison |
| [src/art.js](../src/art.js) | Inline SVG icons for the four execution areas |
| [src/examples.js](../src/examples.js) | Editable Solidity source, example metadata and default arguments |
| [src/values.js](../src/values.js) | Decoding storage, memory and stack words by Solidity type |
| [src/cards.js](../src/cards.js) | Choosing the variable and elements a visual card shows |
| [src/worker.js](../src/worker.js) | Compilation cache, argument negotiation and worker messages |
| [src/engine.js](../src/engine.js) | Standard JSON compilation, ABI handling, EVM execution and source annotations |
| [scripts/build.mjs](../scripts/build.mjs) | Static assets, compiler, bundled JavaScript, notices and gas fixtures |
| [scripts/serve.mjs](../scripts/serve.mjs) | Local static HTTP server bound to 127.0.0.1 |
| [scripts/test.mjs](../scripts/test.mjs) | Compilation, execution, trace and benchmark checks |

## Compilation and inputs

1. The editor sends the source, serialized inputs, last known parameter signature and request ID to the worker.
2. The worker loads the pinned compiler from `compiler.js`. It reuses the last compilation when only arguments change.
3. The engine requests the Solidity AST, ABI, storage layout, creation bytecode, runtime bytecode and runtime source map.
4. It prefers a contract named `Playground` and a function named `run`. Otherwise it looks for a deployable contract and the first declared public or external function. Use one contract with a single entry point for predictable results.
5. When input definitions change, the worker returns the new parameter list. The editor asks for matching values and sends the updated call.
6. Ethers encodes the call and decodes the return value. Enter array values as JSON. Quote integers with more than 15 digits inside arrays to preserve precision.

No import resolver or remote compiler service is configured. Keep contracts self-contained and avoid constructor arguments.

## Execution and tracing

Each run creates a fresh Cancun EVM and deploys the selected bytecode. The call uses its own access history. Changing storage within a successful function is visible throughout that run. Running the example again deploys the initial state again.

The engine walks the runtime bytecode and Solidity source map together, skipping PUSH immediate bytes when advancing the program counter. It associates source ranges with top-level statements in the chosen function. A transition into a new statement captures the previous statement's state. The terminal snapshot is taken at RETURN or STOP, before the frame disappears.

The viewer exposes two levels of detail.

- **Visual** groups words by source declarations. It uses the storage layout, parameter types and inferred stack positions to label the examples. Two memory names with the same pointer can appear as one allocation. Signed integers, booleans, addresses, fixed bytes, strings and packed fields are decoded with their declared types.
- **Raw** shows the captured memory, selected storage slots, ABI input and top stack words. The program counter and opcode identify the boundary at which the snapshot was taken. The calldata selector occupies four bytes and subsequent ABI words use byte offsets.

Visual labels are most dependable for the provided straight-line examples. An optimizer, complex branches or unusual types can change layout. The collector focuses on the outer call and groups nested control flow. It does not reconstruct every internal call, every mapping slot or every compiler temporary. Use a full instruction debugger for those cases.

## Runtime limits

| Resource | Limit |
| --- | --- |
| Source sent to the worker | 14,000 JavaScript string code units |
| ABI call including selector | 4,096 bytes |
| Creation and call gas limits | 3,000,000 each |
| Browser request timeout | 180 seconds for the first compiler download, then 30 seconds for each run |
| Trace | Up to 50 source transitions plus the terminal snapshot |
| Raw memory | First 64 words |
| Raw stack | Top 32 words |
| Storage | Selected slots, up to 96 tracked entries |
| Visual cards | Three values from the variable that changed or that the statement names, a short line for up to two others, and every variable on inspection |

## Hosting and privacy

The live demo at [jorshimayor.github.io/solidity-memory-playground](https://jorshimayor.github.io/solidity-memory-playground/) is a GitHub Pages site. To publish the current `main`, run **Deploy the live demo** from the Actions tab. It installs, builds and tests before it deploys. Merging does not publish. A fork needs its own address in the `og:` and canonical tags in `public/index.html`.

Run `npm ci` and `npm run check`. Serve the contents of `dist/` from one origin. Preserve relative paths, including `worker.js`, `compiler.js`, `fixtures.json` and `fonts/`. The browser needs JavaScript, Web Workers and WebAssembly. The application handles its three views through URL fragments.

Access control is configured by the host. The static files have no built-in sign-in screen. Use a private static host or an authenticated gateway if the deployed copy must remain restricted. Repository visibility and access to a hosted deployment are independent.

The editor keeps drafts in page memory. Reloading loses changes. The theme preference is stored in local storage. The application code sends no source or inputs to a remote compilation endpoint. The site does fetch its own assets, including a compiler of roughly 9 MB on first use, or about 7 MB when the host compresses it.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The local server asks for a build | Run `npm run build` or use `npm run dev`. |
| The editor loads but a run fails to start | Check that the worker and compiler respond with JavaScript at the expected paths and that the browser accepts WebAssembly. |
| A new function asks for inputs | Supply values for its updated ABI. Use JSON arrays such as `[10, 20, 30]`. |
| `Panic (0x32)` | An array access is out of bounds. Inspect the input length and requested index. |
| `Panic (0x11)` | Checked arithmetic overflowed or underflowed. Try smaller operands or inspect the subtraction. |
| A state write fails in a `view` function | Use a memory copy for a local edit, or remove `view` if the function should update state. |
| Changes do not appear after editing source files | Rebuild and reload. The local server serves the current build without a file watcher. |
