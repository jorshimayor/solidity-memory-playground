// Explanations must follow the variable a statement names, not any alias in view.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { fieldNamed, runContract } from './helpers.js'

const SAYS_SHARED = /same (storage|memory) array|name for this array|visible through/
const STATE = 'uint256[2] a = [1, 2]; uint256[2] b = [3, 4];'

const runBody = (body, { state = STATE, mutability = '' } = {}) =>
  runContract(`${state} function run() external ${mutability} returns (uint256) { ${body} }`)

describe('storage', () => {
  test('assigning to a local reference repoints it', async () => {
    const { returned, steps } = await runBody(
      'uint256[2] storage r = a; r = b; r[0] = 99; return a[0];',
    )
    assert.equal(returned, '1')

    assert.equal(steps[2].title, 'Point to different storage')
    assert.match(steps[2].note, /writes nothing to storage/)
    assert.deepEqual(steps[2].storage, steps[1].storage)

    assert.equal(steps[3].title, 'Write through a reference')
    assert.deepEqual(fieldNamed(steps[3], 'storage', 'r').values, ['99', '4'])

    assert.doesNotMatch(steps[4].note, SAYS_SHARED)
    assert.match(steps[4].note, /no longer reach `a`/)
  })

  test('a write to another array ignores an unrelated alias', async () => {
    const { steps } = await runBody('uint256[2] storage r = a; b[0] = 99; return b[0];')
    assert.equal(steps[2].title, 'Update storage')
    assert.doesNotMatch(steps[3].note, SAYS_SHARED)
  })

  test('assigning one state array to another copies it', async () => {
    const { returned, steps } = await runBody('a = b; b[0] = 99; return a[0];')
    assert.equal(returned, '3')
    assert.equal(steps[1].title, 'Copy within storage')
  })
})

describe('memory', () => {
  test('assigning one array to another name repoints it', async () => {
    const { returned, steps } = await runBody(
      `uint256[2] memory a = [uint256(1), 2];
       uint256[2] memory b = [uint256(3), 4];
       b = a; b[0] = 99; return a[0];`,
      { state: '', mutability: 'pure' },
    )
    assert.equal(returned, '99')
    assert.equal(steps[3].title, 'Point to different memory')
    assert.match(steps[5].note, SAYS_SHARED)
  })

  test('assigning storage to an existing variable copies it', async () => {
    const { returned, steps } = await runBody(
      'uint256[2] memory t = a; t = b; t[0] = 99; return b[0];',
      { mutability: 'view' },
    )
    assert.equal(returned, '3')
    assert.equal(steps[2].title, 'Storage copied to memory')
    assert.equal(steps[2].flow, 'storage-memory')
  })

  test('a returned array ignores copies made into other arrays', async () => {
    const { steps } = await runBody(
      'uint256[2] memory t = a; uint256[2] memory z = [uint256(7), 8]; t[0] = 99; return z[0];',
      { mutability: 'view' },
    )
    assert.doesNotMatch(steps.at(-1).note, /memory copy/)
  })
})
