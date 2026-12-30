// Build the static site in dist/: assets, compiler, recorded traces and bundled JavaScript.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import solc from 'solc/soljson.js'
import { measureComparison } from '../src/benchmark.js'
import { compile, run } from '../src/engine/index.js'
import { examples } from '../src/examples.js'

const ASSETS = ['index.html', 'style.css', 'mark.svg', 'social.png']
const FONTS = ['inter', 'jetbrains-mono']
const LICENSES = [
  '@fontsource-variable/jetbrains-mono/LICENSE',
  '@fontsource-variable/inter/LICENSE',
  'lucide/LICENSE',
  'ethers/LICENSE.md',
  'solc/LICENSE',
  '@ethereumjs/common/LICENSE',
  '@ethereumjs/evm/LICENSE',
  '@ethereumjs/util/LICENSE',
]
const COMPILER_NOTICE =
  'Solidity compiler 0.8.30 (GPL-3.0). Corresponding sources and build instructions at https://github.com/ethereum/solidity/tree/v0.8.30'

async function copyAssets() {
  await mkdir('dist/fonts', { recursive: true })
  await Promise.all([
    ...ASSETS.map((name) => copyFile(`public/${name}`, `dist/${name}`)),
    ...FONTS.map((name) =>
      copyFile(
        `node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`,
        `dist/fonts/${name}.woff2`,
      ),
    ),
    copyFile('node_modules/solc/soljson.js', 'dist/compiler.js'),
  ])
}

async function writeNotices() {
  const licenses = await Promise.all(
    LICENSES.map(async (path) => `${path}\n${await readFile(`node_modules/${path}`, 'utf8')}`),
  )
  await writeFile('dist/notices.txt', [COMPILER_NOTICE, ...licenses].join('\n\n') + '\n\n')
}

/** Record the examples so the first page works before the compiler has downloaded. */
async function writeFixtures() {
  const recorded = []
  for (const example of examples) {
    recorded.push({ ...example, trace: await run(compile(solc, example.code), example.args) })
  }
  const comparison = await measureComparison(solc)
  await writeFile('dist/fixtures.json', JSON.stringify({ examples: recorded, comparison }))
  console.table(comparison.results, ['memory', 'calldata'])
}

function bundle() {
  return build({
    entryPoints: { app: 'src/ui/app.js', worker: 'src/worker.js' },
    outdir: 'dist',
    bundle: true,
    minify: true,
    platform: 'browser',
    legalComments: 'eof',
    define: { 'process.env.DEBUG': 'undefined', 'process.env.NODE_ENV': '"production"' },
  })
}

await copyAssets()
await Promise.all([writeNotices(), writeFixtures(), bundle()])
