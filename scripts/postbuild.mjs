// Script de postbuild: genera un 404.html con redirección SPA para GitHub Pages.
// Se copia a dist/ para que cualquier ruta profunda recargue la app.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist404 = join(root, 'dist', '404.html')

const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="refresh" content="0; url=./" />
    <title>Isla Mercado</title>
    <script>
      // Redirección SPA: cualquier ruta inexistente en GitHub Pages vuelve al inicio de la app.
      window.location.replace('./')
    </script>
  </head>
  <body>
    Redirigiendo a Isla Mercado… <a href="./">Ir al inicio</a>
  </body>
</html>
`

if (existsSync(dirname(dist404))) {
  writeFileSync(dist404, html, 'utf8')
  console.log('✓ dist/404.html generado (redirección SPA para GitHub Pages)')
} else {
  console.warn('⚠ dist/ no existe; se omite la generación de 404.html')
}

// Service worker: versión única por despliegue + lista de archivos esenciales a precargar
// (los JS/CSS que enlaza index.html). Así cada deploy actualiza la app instalada.
const swPath = join(root, 'dist', 'sw.js')
const indexPath = join(root, 'dist', 'index.html')
if (existsSync(swPath) && existsSync(indexPath)) {
  const index = readFileSync(indexPath, 'utf8')
  const precache = [...index.matchAll(/(?:src|href)="\.\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1])
  const build = `${Date.now().toString(36)}-${(process.env.GITHUB_SHA || 'local').slice(0, 7)}`
  const sw = readFileSync(swPath, 'utf8')
    .replace("'__BUILD__'", JSON.stringify(build))
    .replace('self.__PRECACHE__ || []', JSON.stringify(precache))
  writeFileSync(swPath, sw, 'utf8')
  console.log(`✓ dist/sw.js versión ${build} · precarga ${precache.length} archivos`)
}
