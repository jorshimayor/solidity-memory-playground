// A card must bring a change into view, whichever variable or element it lands in.
import assert from 'node:assert/strict'
import { before, describe, test } from 'node:test'
import { pick } from '../src/ui/cards.js'
import { runContract } from './helpers.js'

const storageCard = ({ steps }, index) => pick(steps[index], steps[index - 1], 'storage')

describe('with several variables', () => {
  let trace
  before(async () => {
    trace = await runContract(`
      uint256[2] a = [1, 2];
      uint256[2] b = [3, 4];
      function run() external returns (uint256) {
        uint256[2] storage r = a;
        r = b;
        r[0] = 99;
        return a[0];
      }`)
  })

  test('shows the variable that changed', () => {
    const { field, changed, others } = storageCard(trace, 3)
    assert.equal(field.name, 'b = r')
    assert.deepEqual([...changed], [0])
    assert.deepEqual(
      others.map(({ name }) => name),
      ['a'],
    )
  })

  test('shows the variable a statement names when nothing changed', () => {
    assert.equal(storageCard(trace, 1).field.name, 'a = r')
    assert.equal(storageCard(trace, 4).field.name, 'a')
  })
})

test('scrolls to a changed element', async () => {
  const trace = await runContract(`
    uint256[6] n = [1, 2, 3, 4, 5, 6];
    function run() external returns (uint256) { n[5] = 99; return n[5]; }`)
  const { start, changed } = storageCard(trace, 1)
  assert.equal(start, 3)
  assert.deepEqual([...changed], [5])
  assert.equal(storageCard(trace, 0).start, 0)
})
