// Values are decoded with the types and byte offsets in the compiler's storage layout.
import assert from 'node:assert/strict'
import { before, describe, test } from 'node:test'
import { fieldNamed, runContract, runSource, exampleById } from './helpers.js'

const LONG_TEXT = 'A sentence that needs more than thirty-two bytes.'

describe('storage values', () => {
  let steps
  before(async () => {
    ;({ steps } = await runContract(`
      enum Mode { Off, On }
      struct S { uint128 p; int64 q; bool r; }
      int256 x = -5;
      uint128 u = 7;
      bool ok = true;
      int8 small = -3;
      address who = address(0x1234);
      bytes4 tag = 0x12345678;
      Mode mode = Mode.On;
      S s = S(9, -2, true);
      int16[3] list = [int16(-1), 2, -3];
      bool[2] flags = [true, false];
      string word = "hello";
      string long = "${LONG_TEXT}";
      mapping(uint256 => uint256) m;
      uint8[2][2] grid = [[1, 2], [3, 4]];

      function run() external returns (int256) {
        x = -6;
        m[1] = 5;
        return x;
      }`))
  })

  const expected = {
    x: ['-5'],
    u: ['7'],
    ok: ['true'],
    small: ['-3'],
    who: ['0x0000000000000000000000000000000000001234'],
    tag: ['0x12345678'],
    mode: ['1'],
    s: ['9', '-2', 'true'],
    list: ['-1', '2', '-3'],
    flags: ['true', 'false'],
    word: ['"hello"'],
    long: [`"${LONG_TEXT}"`],
    m: [],
  }
  for (const [name, values] of Object.entries(expected)) {
    test(name, () => assert.deepEqual(fieldNamed(steps[0], 'storage', name).values, values))
  }

  test('updates are decoded too', () => {
    assert.deepEqual(fieldNamed(steps[1], 'storage', 'x').values, ['-6'])
  })

  test('struct members are labelled', () => {
    assert.deepEqual(fieldNamed(steps[0], 'storage', 's').labels, ['p', 'q', 'r'])
  })

  test('nested arrays are labelled as whole slots', () => {
    const { labels } = fieldNamed(steps[0], 'storage', 'grid')
    assert(labels.length === 2 && labels.every((label) => /^slot \d+$/.test(label)))
  })
})

test('packed array elements share a slot', async () => {
  const { steps } = await runSource(exampleById('copy').code.replaceAll('uint256', 'uint8'), ['42'])
  assert.deepEqual(steps[0].vars.storage[0].values, ['10', '20', '30'])
})

test('signed values are decoded in memory, on the stack and after the call', async () => {
  const { returned, steps } = await runContract(
    `function run(int256 v) external pure returns (int256) {
      int256[2] memory t = [int256(-1), 2];
      t[0] = v;
      return t[0];
    }`,
    ['-5'],
  )
  assert.equal(returned, '-5')
  assert.deepEqual(fieldNamed(steps[2], 'memory', 't').values, ['-5', '2'])
  assert.deepEqual(fieldNamed(steps[3], 'memory', 't').values, ['-5', '2'])

  const [stack] = steps[1].vars.stack
  assert.equal(stack.values[stack.labels.indexOf('v')], '-5')
})
