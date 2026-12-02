// Plain static file server, no TanStack code. Mimics a typical static host.
//   node scripts/static-server.mjs [port] [--fallback]
// Without --fallback: unknown paths get 404.
// With --fallback: unknown paths get dist/client/_shell.html with status 200 (the "rewrite").
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../dist/client/', import.meta.url))
const port = Number(process.argv[2] ?? 4000)
const fallback = process.argv.includes('--fallback')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' }

async function resolveFile(urlPath) {
  const p = normalize(join(root, decodeURIComponent(urlPath)))
  if (!p.startsWith(root.replace(/[\\/]$/, ''))) return null
  try {
    const s = await stat(p)
    if (s.isDirectory()) return join(p, 'index.html') // directory index, like most hosts
    return p
  } catch { return null }
}

http.createServer(async (req, res) => {
  const urlPath = new URL(req.url, 'http://x').pathname
  let file = await resolveFile(urlPath)
  let status = 200
  try {
    if (!file) throw new Error('missing')
    await stat(file)
  } catch {
    file = fallback ? join(root, '_shell.html') : null
  }
  if (!file) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('404 not found\n') }
  res.writeHead(status, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
  res.end(await readFile(file))
}).listen(port, () => console.log(`serving ${root} on :${port} fallback=${fallback}`))
