import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { before, describe, test } from 'node:test'
import { compile } from '../src/engine/index.js'
import { examples } from '../src/examples.js'
import { runExample, solc } from './helpers.js'

const expectedResults = {
  copy: '10',
  storage: '99',
  memory: '99',
  calldata: '10',
  decode: '99',
  stack: '84',
  persist: '4',
}

test('the pinned compiler is loaded', () => {
  const version = solc.cwrap('solidity_version', 'string', [])()
  assert.match(version, /^0\.8\.30\+commit\.73712a01/)
})

test('every example has an expected result', () => {
  assert.deepEqual(
    examples.map(({ id }) => id),
    Object.keys(expectedResults),
  )
})

describe('each example', () => {
  let recorded
  before(async () => {
    recorded = JSON.parse(await readFile('dist/fixtures.json', 'utf8')).examples
  })

  for (const { id, code } of examples) {
    test(`${id} returns ${expectedResults[id]} and matches its recorded trace`, async () => {
      const trace = await runExample(id)
      const { steps } = trace
      const statements = compile(solc, code).functionNode.body.statements
      const lineCount = code.split('\n').length

      assert.equal(trace.returned, expectedResults[id])
      assert.deepEqual(
        JSON.parse(JSON.stringify(trace)),
        recorded.find((example) => example.id === id).trace,
      )
      assert.equal(steps.length, statements.length + 1)
      assert.equal(trace.gas, steps.at(-1).gas)
      assert(steps.every(({ line }) => line >= 1 && line <= lineCount))
      assert(steps.every(({ gas }, index) => index === 0 || gas >= steps[index - 1].gas))
    })
  }
})

// Independent facts about the EVM's words. These catch errors shared by the build and the tests.
describe('raw words', () => {
  test('a memory copy leaves storage alone', async () => {
    const { steps } = await runExample('copy')
    assert.equal(steps[1].line, 10)
    assert.equal(steps[1].flow, 'storage-memory')
    assert.equal(steps[1].vars.memory[0].offset, '128')
    assert.equal(steps[2].storage[0], '10')
    assert.equal(steps[2].mem[4], '99')
    assert.equal(steps[2].mem[2], '224', 'the free memory pointer moves past the array')
  })

  test('a storage reference writes to the slot', async () => {
    const { steps } = await runExample('storage')
    assert.equal(steps[1].vars.storage[0].alias, true)
    assert.equal(steps[2].storage[0], '99')
  })

  test('two memory names hold the same address', async () => {
    const { steps } = await runExample('memory')
    assert.equal(steps[2].vars.memory[0].alias, true)
    assert.deepEqual(steps[2].stack.slice(-2), ['128', '128'])
    assert.equal(steps[3].mem[4], '99')
  })

  test('a calldata read allocates no array', async () => {
    const { steps } = await runExample('calldata')
    assert.equal(steps[1].vars.memory.length, 0)
    assert.equal(steps[1].stack.at(-1), '10')
  })

  test('a calldata copy is writable and leaves the input alone', async () => {
    const { steps } = await runExample('decode')
    assert.deepEqual(steps[2].mem.slice(4, 8), ['3', '99', '20', '30'])
    assert.deepEqual(steps[2].vars.calldata[0].values, ['10', '20', '30'])
  })

  test('assigning an integer copies its value', async () => {
    const { steps } = await runExample('stack')
    assert.deepEqual(steps[3].stack.slice(-2), ['7', '12'])
  })

  test('a state array keeps its own elements', async () => {
    const { steps } = await runExample('persist')
    assert.equal(steps[2].storage[0], '4')
    assert.equal(steps[2].mem[4], '99')
  })
})
