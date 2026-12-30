# Contributing

Use Node.js 24 and install with `npm ci`. To run a complete local check, use `npm run check`. To inspect the checked build, use `npm start` and open [the local playground](http://127.0.0.1:4173).

## Code style

Prettier formats the code and ESLint checks it. Run `npm run format` before you commit. `npm run check` fails on either.

Keep each module to one job and name things in full. Add a comment when the reason for the code is not obvious from reading it. The [source map](docs/architecture.md#source-map) lists what each file does.

## Add a lesson

1. Add an entry to [src/examples.js](src/examples.js). Give it a unique `id`, a short `title`, a `hint`, default `args`, a zero-based opening checkpoint named `focus` and compilable Solidity `code`.
2. Keep the example small. Use one contract and a `run` function. Choose starting values that make a wrong alias or accidental copy easy to spot.
3. In [test/examples.test.js](test/examples.test.js), add the expected result to `expectedResults`. Add a separate assertion about the underlying words, the pointer or the alias. A correct return value alone may hide an incorrect trace.
4. Update the [example guide](docs/examples.md), the README and any fixed lesson counts in the app, tests or docs.
5. Run `npm run check`. Inspect the lesson in both Visual and Raw modes. Change the default argument, step backward, reset and confirm the original state returns.

## Change the compiler or EVM

Keep dependency versions pinned. Update the compiler loader, expected version, source pragmas, target fork, UI settings and documentation together. Compare the old and new gas tables. A different bytecode layout may also change offsets, stack positions or the source ranges visited.

The build regenerates fixtures. Comparing the test execution to those fixtures catches inconsistencies between the build and execution paths. Independent assertions about return values, aliasing and memory contents catch errors that could otherwise occur in both paths.

## Before submitting a change

GitHub Actions runs `npm run check` on every push and pull request.

- Confirm a fresh install and `npm run check` pass.
- Test the edited example, one invalid input and recovery after fixing it.
- Check narrow and wide layouts if the interface changed.
- Keep generated `dist/` files, dependency folders, credentials and local configuration out of the commit.
- Explain the observed behavior, expected behavior and validation steps in the pull request.

Report a reproduction with the Solidity snippet, input, compiler settings, checkpoint and expected result. Remove any private information from the sample.
