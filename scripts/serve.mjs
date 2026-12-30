// Loopback-only server for the files emitted by scripts/build.mjs.
import { createServer } from 'node:http'
import { createReadStream, existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { extname, join } from 'node:path'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const port = Number(process.env.PORT ?? 4173)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json',
}

if (!existsSync(join(root, 'fixtures.json'))) {
  console.error('Build the playground first with npm run build.')
  process.exit(1)
}

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }

  const path = req.url.split('?')[0]
  const name = path === '/' ? 'index.html' : path.slice(1)
  if (!/^(fonts\/)?[\w-]+\.[a-z0-9]+$/.test(name) || !types[extname(name)]) {
    res.writeHead(404).end('File not found')
    return
  }

  const file = join(root, name)
  const info = await stat(file).catch(() => undefined)
  if (!info?.isFile()) {
    res.writeHead(404).end('File not found')
    return
  }
  res.writeHead(200, {
    'Content-Type': types[extname(file)],
    'Content-Length': info.size,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  if (req.method === 'HEAD') res.end()
  else
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res)
})
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'Port ' + port + ' is busy. Set PORT to another number, e.g. 4174.'
      : error.message,
  )
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => {
  console.log(
    'Solidity Memory Playground is running at http://127.0.0.1:' + server.address().port + '/',
  )
})
