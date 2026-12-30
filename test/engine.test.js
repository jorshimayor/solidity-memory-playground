import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { compile, run } from '../src/engine/index.js'
import { exampleById, runContract, runExample, solc } from './helpers.js'

const compileEdited = (id, from, to) => compile(solc, exampleById(id).code.replace(from, to))

describe('compiler errors', () => {
  test('a view function cannot write through a storage reference', () => {
    assert.throws(
      () => compileEdited('copy', 'memory temp', 'storage temp'),
      /cannot be declared as view/,
    )
  })

  test('syntax errors are reported', () => {
    assert.throws(() => compileEdited('copy', 'temp[0] = value;', 'temp[0] = ;'), /ParserError/)
  })

  test('calldata cannot be modified', () => {
    assert.throws(
      () => compileEdited('calldata', 'return first;', 'values[0] = first; return first;'),
      /read-only|cannot be modified|not lvalue/i,
    )
  })

  test('constructor parameters and missing functions are explained', async () => {
    await assert.rejects(
      async () => runContract('constructor(uint256 x) {} function run() external {}'),
      /without constructor parameters/,
    )
    await assert.rejects(async () => runContract('uint256 x;'), /Add a public or external function/)
  })
})

describe('execution errors', () => {
  const failures = [
    ['an array index out of bounds', 'uint256[] memory a; return a[0];', /0x32.*out of bounds/],
    ['arithmetic underflow', 'uint256 x = 0; return x - 1;', /0x11.*underflow/],
    ['division by zero', 'uint256 x = 0; return 1 / x;', /0x12.*zero/],
    ['a require message', 'require(false, "nope"); return 1;', /nope/],
    ['running out of gas', 'while (true) {} return 1;', /out of gas/],
  ]
  for (const [name, body, message] of failures) {
    test(name, () =>
      assert.rejects(runContract(`function run() external returns (uint256) { ${body} }`), message),
    )
  }

  test('a custom error', () =>
    assert.rejects(
      runContract('error Bad(uint256 code); function run() external { revert Bad(7); }'),
      /Bad\(7\)/,
    ))
})

describe('inputs', () => {
  test('invalid values are rejected', async () => {
    await assert.rejects(runExample('copy', { args: ['-5'] }), /inputs/)
    await assert.rejects(runExample('copy', { args: [''] }), /Enter a value for value/)
    await assert.rejects(runExample('calldata', { args: ['1, 2'] }), /JSON array/)
    await assert.rejects(runExample('calldata', { args: ['[]'] }), /out of bounds/)
  })

  test('integers above the JavaScript safe range keep their precision', async () => {
    const maximum = String(2n ** 256n - 1n)
    assert.equal((await runExample('calldata', { args: [`[${maximum}]`] })).returned, maximum)
  })

  test('edited code and arguments are used', async () => {
    const { returned } = await runExample('copy', {
      args: ['74'],
      replace: ['return numbers', 'return temp'],
    })
    assert.equal(returned, '74')
  })
})

test('each run starts from a fresh deployment', async () => {
  const unit = compile(solc, exampleById('storage').code)
  assert.equal((await run(unit, ['41'])).steps[2].storage[0], '41')
  assert.equal((await run(unit, ['57'])).steps[0].storage[0], '10')
})

test('functions with loops fall back to raw checkpoints', async () => {
  const { returned, steps } = await runContract(
    `function run(uint256[] calldata values) external pure returns (uint256) {
      uint256 total;
      for (uint256 i; i < values.length; i++) { total += values[i]; }
      return total;
    }`,
    ['[1, 2, 3]'],
  )
  assert.equal(returned, '6')
  assert.equal(steps.at(-1).linear, false)
  assert.equal(steps[1].title, 'Source checkpoint')
})
