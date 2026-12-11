// Postbuild de IslaMercado (GitHub Pages):
//  1. Páginas pregeneradas para Google y para las vistas previas de WhatsApp/Facebook:
//     cada anuncio público (…/publicacion/<id>/index.html), cada categoría y las páginas
//     principales, con su título, descripción, foto y datos estructurados. GitHub Pages
//     las sirve con estado 200, así que Google las indexa.
//  2. 404.html = copia de la app: cualquier otra ruta (p. ej. un anuncio publicado después
//     del último despliegue) abre igual la web. El despliegue se repite cada 6 horas.
//  3. sitemap.xml con todas las URLs públicas.
//  4. Versión del service worker y lista de archivos a precargar.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const indexPath = join(dist, 'index.html')
if (!existsSync(indexPath)) {
  console.warn('⚠ dist/index.html no existe; se omite el postbuild')
  process.exit(0)
}

const BASE = process.env.VITE_BASE || '/islamercado/'
const SITE = (process.env.SITE_URL || `https://chainff17.github.io${BASE}`).replace(/\/?$/, '/')
const index = readFileSync(indexPath, 'utf8')

/* ───────────── Datos públicos de Supabase (los mismos que ve cualquier visitante) ───────────── */
const supa = readFileSync(join(root, 'src/lib/supabase.ts'), 'utf8')
const SUPA_URL = process.env.VITE_SUPABASE_URL || supa.match(/PUBLIC_SUPABASE_URL\s*=\s*'([^']+)'/)?.[1]
const SUPA_KEY = process.env.VITE_SUPABASE_ANON_KEY || supa.match(/PUBLIC_SUPABASE_ANON_KEY\s*=\s*'([^']+)'/)?.[1]

async function rest(path) {
  const res = await fetch(`${SUPA_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}` },
    signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
  return res.json()
}

let listings = []
let categories = []
try {
  ;[listings, categories] = await Promise.all([
    rest('listings?select=id,title,description,price_usd,currency,price_period,province,city,images,condition,updated_at,bumped_at,category_id&status=eq.active&order=bumped_at.desc&limit=5000'),
    rest('categories?select=id,slug,name&order=id'),
  ])
  console.log(`✓ Supabase: ${listings.length} anuncios públicos, ${categories.length} categorías`)
} catch (e) {
  // Sin conexión (p. ej. compilando en local): se generan solo las páginas fijas
  console.warn(`⚠ No se pudieron leer los anuncios (${e.message.slice(0, 80)}); solo páginas fijas`)
}

/* ───────────────────────── Utilidades ───────────────────────── */
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
const clip = (s, n) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t
}
const money = (v, cur) => {
  const n = Number(v)
  const num = n.toLocaleString('es-ES', { maximumFractionDigits: n % 1 ? 2 : 0 })
  return cur === 'USD' ? `$${num} USD` : `${num} ${cur}`
}
const PERIOD = { mes: 'al mes', dia: 'por día', noche: 'por noche', semana: 'por semana', hora: 'por hora' }
function imageUrl(path) {
  if (!path) return `${SITE}og-image.jpg`
  if (/^https?:\/\//.test(path)) return path
  if (path.startsWith('/seed/') || path.startsWith('./seed/')) return SITE + path.replace(/^\.?\//, '')
  return `${SUPA_URL}/storage/v1/object/public/listing-images/${path.replace(/^\/+/, '')}`
}

/** Copia de index.html con título, descripción, canónica, Open Graph y contenido estático. */
function page({ path, title, description, image, imageAlt, jsonld, body, type = 'website' }) {
  const url = SITE + path
  const full = esc(title)
  const desc = esc(clip(description, 160))
  let html = index
    .replace(/<title>[^<]*<\/title>/, `<title>${full}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${desc}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:type" content=")[^"]*/, `$1${type}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${full}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${desc}`)
    .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${full}`)
    .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${desc}`)
  if (image) {
    html = html
      .replace(/(<meta property="og:image" content=")[^"]*/, `$1${esc(image)}`)
      .replace(/(<meta property="og:image:secure_url" content=")[^"]*/, `$1${esc(image)}`)
      .replace(/(<meta name="twitter:image" content=")[^"]*/, `$1${esc(image)}`)
      .replace(/\s*<meta property="og:image:(type|width|height)"[^>]*>/g, '')
      .replace(/(<meta property="og:image:alt" content=")[^"]*/, `$1${esc(imageAlt || title)}`)
  }
  if (jsonld) {
    // Datos estructurados (no se ejecutan: la CSP no los bloquea)
    const json = JSON.stringify(jsonld).replace(/</g, '\\u003c')
    html = html.replace('</head>', `    <script type="application/ld+json">${json}</script>\n  </head>`)
  }
  // Contenido visible para buscadores sin JavaScript; React lo reemplaza al arrancar
  if (body) html = html.replace('<div id="root"></div>', `<div id="root"><main class="prerender">${body}</main></div>`)
  return html
}

// publicacion/<id>.html: GitHub Pages lo sirve en …/publicacion/<id> sin redirigir a una barra final
function write(path, html) {
  const file = join(dist, `${path}.html`)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, html, 'utf8')
}

const today = new Date().toISOString().slice(0, 10)
const urls = [{ loc: SITE, lastmod: today, priority: '1.0', changefreq: 'daily' }]

/* ───────────────────────── Páginas fijas ───────────────────────── */
const STATIC = [
  ['buscar', 'Anuncios en toda Cuba', 'Busca entre los anuncios de las 16 provincias: teléfonos, autos, casas, electrodomésticos, ropa y más. Paga en CUP, USD o MLC.', '0.9', 'daily'],
  ['categorias', 'Todas las categorías', 'Explora IslaMercado por categoría: vehículos, inmuebles, telefonía, electrónica, hogar, moda, servicios, empleos y más.', '0.7', 'weekly'],
  ['mapa', 'Mapa de anuncios', 'Mira en el mapa qué se vende cerca de ti, de Pinar del Río a Guantánamo.', '0.6', 'daily'],
  ['planes', 'Planes para vendedores', 'Publica gratis hasta 3 anuncios. Si vendes más, elige un plan desde 5 USD al mes y paga por Transfermóvil, EnZona o Zelle.', '0.6', 'monthly'],
  ['ayuda', 'Ayuda', 'Cómo comprar, vender, publicar anuncios, pagar e instalar IslaMercado en tu teléfono.', '0.5', 'monthly'],
  ['seguridad', 'Compra segura', 'Consejos para comprar y vender seguro en IslaMercado y cómo reportar anuncios sospechosos.', '0.4', 'yearly'],
  ['terminos', 'Términos y condiciones', 'Términos y condiciones de uso de IslaMercado.', '0.2', 'yearly'],
  ['privacidad', 'Política de privacidad', 'Cómo protege IslaMercado tus datos.', '0.2', 'yearly'],
  ['registro', 'Crear cuenta', 'Crea tu cuenta gratis en IslaMercado y publica tus primeros 3 anuncios sin pagar nada.', '0.3', 'yearly'],
]
for (const [path, title, description, priority, changefreq] of STATIC) {
  write(path, page({ path, title: `${title} · IslaMercado`, description, body: `<h1>${esc(title)}</h1><p>${esc(description)}</p>` }))
  urls.push({ loc: SITE + path, lastmod: today, priority, changefreq })
}

/* ───────────────────────── Categorías ───────────────────────── */
const catById = new Map(categories.map((c) => [c.id, c]))
for (const c of categories) {
  const path = `categoria/${c.slug}`
  const items = listings.filter((l) => l.category_id === c.id).slice(0, 30)
  const description = `Compra y vende ${c.name.toLowerCase()} en las 16 provincias de Cuba. ${items.length ? `${items.length} ${items.length === 1 ? 'anuncio activo' : 'anuncios activos'}` : 'Anuncios nuevos cada día'} en IslaMercado.`
  const list = items.map((l) => `<li><a href="${BASE}publicacion/${l.id}">${esc(l.title)}</a> · ${esc(money(l.price_usd, l.currency))} · ${esc(l.province)}</li>`).join('')
  write(path, page({ path, title: `${c.name} en Cuba · IslaMercado`, description, body: `<h1>${esc(c.name)} en Cuba</h1><p>${esc(description)}</p>${list ? `<ul>${list}</ul>` : ''}` }))
  urls.push({ loc: SITE + path, lastmod: today, priority: '0.7', changefreq: 'daily' })
}

/* ───────────────────────── Anuncios ───────────────────────── */
const CONDITION = { nuevo: 'https://schema.org/NewCondition', como_nuevo: 'https://schema.org/UsedCondition', 'like-new': 'https://schema.org/UsedCondition', usado: 'https://schema.org/UsedCondition', mal: 'https://schema.org/DamagedCondition' }
for (const l of listings) {
  const path = `publicacion/${l.id}`
  const price = `${money(l.price_usd, l.currency)}${l.price_period && PERIOD[l.price_period] ? ` ${PERIOD[l.price_period]}` : ''}`
  const place = l.city && l.city !== l.province ? `${l.city}, ${l.province}` : l.province
  const img = imageUrl(l.images?.[0])
  const cat = catById.get(l.category_id)
  const description = `${price} · ${place}. ${clip(l.description, 120)}`
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: l.title,
    description: clip(l.description, 500) || l.title,
    image: (l.images?.length ? l.images : [null]).slice(0, 4).map(imageUrl),
    url: SITE + path,
    ...(cat ? { category: cat.name } : {}),
    // MLC no es un código ISO 4217: esos anuncios van sin oferta
    ...(l.currency === 'USD' || l.currency === 'CUP'
      ? {
          offers: {
            '@type': 'Offer',
            price: Number(l.price_usd),
            priceCurrency: l.currency,
            availability: 'https://schema.org/InStock',
            ...(CONDITION[l.condition] ? { itemCondition: CONDITION[l.condition] } : {}),
            areaServed: { '@type': 'AdministrativeArea', name: `${l.province}, Cuba` },
            url: SITE + path,
          },
        }
      : {}),
  }
  const body = [
    `<h1>${esc(l.title)}</h1>`,
    `<p><strong>${esc(price)}</strong> · ${esc(place)}${cat ? ` · <a href="${BASE}categoria/${cat.slug}">${esc(cat.name)}</a>` : ''}</p>`,
    l.description ? `<p>${esc(clip(l.description, 1200))}</p>` : '',
  ].join('')
  write(path, page({ path, type: 'product', title: `${l.title} · ${price} · IslaMercado`, description, image: img, imageAlt: l.title, jsonld, body }))
  urls.push({ loc: SITE + path, lastmod: String(l.bumped_at || l.updated_at || today).slice(0, 10), priority: '0.8', changefreq: 'weekly' })
}

/* ───────────────────────── 404, sitemap y robots ───────────────────────── */
// 404.html: la app completa (rutas como /mensajes o anuncios nuevos funcionan igual), sin indexar
writeFileSync(join(dist, '404.html'), index.replace('<meta name="referrer"', '<meta name="robots" content="noindex" />\n    <meta name="referrer"'), 'utf8')

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${u.lastmod}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`).join('\n')}
</urlset>
`
writeFileSync(join(dist, 'sitemap.xml'), sitemap, 'utf8')
const robotsPath = join(dist, 'robots.txt')
if (existsSync(robotsPath)) writeFileSync(robotsPath, readFileSync(robotsPath, 'utf8').replace(/__SITE__/g, SITE).replace(/__BASE__/g, BASE), 'utf8')
console.log(`✓ ${STATIC.length + categories.length + listings.length} páginas pregeneradas · sitemap.xml con ${urls.length} URLs · 404.html`)

/* ───────────────────────── Service worker ───────────────────────── */
// Versión única por despliegue + archivos esenciales a precargar (los JS/CSS que enlaza index.html).
const swPath = join(dist, 'sw.js')
if (existsSync(swPath)) {
  const baseRe = BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const precache = [...index.matchAll(new RegExp(`(?:src|href)="(?:\\./|${baseRe})(assets/[^"]+\\.(?:js|css))"`, 'g'))].map((m) => m[1])
  const build = `${Date.now().toString(36)}-${(process.env.GITHUB_SHA || 'local').slice(0, 7)}`
  const sw = readFileSync(swPath, 'utf8')
    .replace("'__BUILD__'", JSON.stringify(build))
    .replace('self.__PRECACHE__ || []', JSON.stringify(precache))
  writeFileSync(swPath, sw, 'utf8')
  console.log(`✓ dist/sw.js versión ${build} · precarga ${precache.length} archivos`)
}
