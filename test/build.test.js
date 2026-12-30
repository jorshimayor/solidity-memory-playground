import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { test } from 'node:test'
import { measureComparison } from '../src/benchmark.js'
import { highlightSolidity } from '../src/ui/highlight.js'
import { solc } from './helpers.js'

test('all 20 gas measurements match the recorded comparison', async () => {
  const { comparison } = JSON.parse(await readFile('dist/fixtures.json', 'utf8'))
  const measured = await measureComparison(solc)
  assert.deepEqual(measured, comparison)

  const pairs = Object.values(measured.results)
  assert.equal(pairs.length * 2, 20)
  assert(pairs.every(({ memory, calldata }) => memory > calldata))
})

test('the article’s figures still hold', async () => {
  const { results } = await measureComparison(solc)
  assert.equal(results['false-64'].memory, 15551)
  assert.equal(results['false-64'].calldata, 685)
})

test('the highlighter escapes markup and keeps keywords in comments plain', () => {
  assert.equal(
    highlightSolidity('// return <b>'),
    '<span class="comment">// return &lt;b&gt;</span>',
  )
  assert.equal(
    highlightSolidity('return f(1);'),
    '<span class="kw">return</span> <span class="fn">f</span>(<span class="num">1</span>);',
  )
})

test('the build contains every file the page loads', async () => {
  const files = [
    'index.html',
    'style.css',
    'app.js',
    'worker.js',
    'compiler.js',
    'mark.svg',
    'social.png',
    'notices.txt',
    'fonts/inter.woff2',
    'fonts/jetbrains-mono.woff2',
  ]
  for (const file of files) assert((await stat(`dist/${file}`)).size > 100, file)
})
