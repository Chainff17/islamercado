// Sirve dist/ igual que GitHub Pages (para probar en local): /islamercado/x → x, x.html,
// x/index.html o, si no existe, 404.html con estado 404. Uso: npm run preview:pages
import http from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const BASE = process.env.VITE_BASE || '/islamercado/'
const PORT = Number(process.env.PORT || 4173)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.mp4': 'video/mp4' }

const isFile = (p) => existsSync(p) && statSync(p).isFile()

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    if (!url.pathname.startsWith(BASE)) {
      res.writeHead(302, { Location: BASE })
      return res.end()
    }
    const rel = normalize(decodeURIComponent(url.pathname.slice(BASE.length))).replace(/^(\.\.[/\\])+/, '')
    const base = join(dist, rel)
    const file = [base, `${base}.html`, join(base, 'index.html')].find(isFile)
    const status = file ? 200 : 404
    const path = file ?? join(dist, '404.html')
    res.writeHead(status, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' })
    createReadStream(path).pipe(res)
  })
  .listen(PORT, '0.0.0.0', () => console.log(`IslaMercado en http://0.0.0.0:${PORT}${BASE}`))
