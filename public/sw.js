/* IslaMercado — service worker (app instalable + ahorro de datos)
 *
 * Estrategias:
 *  - Páginas (HTML): red primero; sin conexión → copia guardada.
 *  - /assets/* (JS, CSS, fuentes con hash): caché primero (nunca cambian).
 *  - Fotos de anuncios (Supabase Storage público, Unsplash) y mosaicos del mapa: caché primero, con límite.
 *  - API de Supabase (datos, login, realtime): NUNCA se guarda en caché.
 *
 * BUILD y PRECACHE los rellena scripts/postbuild.mjs en cada despliegue.
 */
const BUILD = '__BUILD__'
const PRECACHE = self.__PRECACHE__ || []
const SHELL = `im-shell-${BUILD}`
const ASSETS = 'im-assets'
const IMAGES = 'im-images'
const MAX_ASSETS = 80
const MAX_IMAGES = 250
const TILES = 'im-tiles'
const MAX_TILES = 400

const scopeUrl = new URL(self.registration.scope)
const INDEX = new URL('index.html', scopeUrl).href

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL)
      await shell.addAll([INDEX]).catch(() => {})
      const assets = await caches.open(ASSETS)
      await Promise.all(PRECACHE.map((u) => assets.add(new URL(u, scopeUrl).href).catch(() => {})))
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k.startsWith('im-shell-') && k !== SHELL).map((k) => caches.delete(k)))
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {})
      await self.clients.claim()
    })(),
  )
})

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i])
}

function isMapTile(url) {
  return (
    url.hostname === 'tile.openstreetmap.org' ||
    url.hostname === 'server.arcgisonline.com' ||
    url.hostname.endsWith('.basemaps.cartocdn.com')
  )
}

function isPublicImage(url) {
  if (url.hostname.endsWith('.supabase.co')) return url.pathname.includes('/storage/v1/object/public/')
  return url.hostname === 'images.unsplash.com'
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // 1) Navegación: red primero, copia guardada sin conexión
  if (req.mode === 'navigate' && url.origin === scopeUrl.origin) {
    event.respondWith(
      (async () => {
        try {
          const preload = await event.preloadResponse
          const res = preload || (await fetch(req))
          if (res.ok && (url.pathname === scopeUrl.pathname || url.pathname.endsWith('/index.html'))) {
            const copy = res.clone()
            caches.open(SHELL).then((c) => c.put(INDEX, copy))
          }
          return res
        } catch {
          const cached = await caches.match(INDEX)
          return (
            cached ||
            new Response(
              '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sin conexión</title><body style="font-family:system-ui;padding:40px;text-align:center;color:#29261f;background:#fbf8f3"><h1>Sin conexión</h1><p>IslaMercado necesita internet. Revisa tus datos o el wifi y vuelve a intentarlo.</p><button onclick="location.reload()" style="padding:10px 18px;border:0;border-radius:8px;background:#b4532f;color:#fff;font-size:15px">Reintentar</button>',
              { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
            )
          )
        }
      })(),
    )
    return
  }

  // 2) Archivos de la app con hash (JS/CSS/fuentes): caché primero
  if (url.origin === scopeUrl.origin && url.pathname.startsWith(`${scopeUrl.pathname}assets/`)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(req)
        if (cached) return cached
        const res = await fetch(req)
        if (res.ok) {
          const copy = res.clone()
          caches.open(ASSETS).then((c) => c.put(req, copy).then(() => trim(ASSETS, MAX_ASSETS)))
        }
        return res
      })(),
    )
    return
  }

  // 3) Fotos públicas y mosaicos del mapa: caché primero (se piden con CORS para no guardar respuestas opacas)
  if (isPublicImage(url) || isMapTile(url)) {
    const bucket = isMapTile(url) ? TILES : IMAGES
    const max = bucket === TILES ? MAX_TILES : MAX_IMAGES
    event.respondWith(
      (async () => {
        const cache = await caches.open(bucket)
        const cached = await cache.match(req.url)
        if (cached) return cached
        try {
          const res = await fetch(req.url, { mode: 'cors', credentials: 'omit' })
          if (res.ok) {
            cache.put(req.url, res.clone()).then(() => trim(bucket, max))
          }
          return res
        } catch {
          return fetch(req)
        }
      })(),
    )
    return
  }

  // 4) Resto (API de Supabase, Turnstile, etc.): directo a la red, sin caché
})

// Notificaciones del sistema: al tocarlas, abre/enfoca IslaMercado en la sección correcta
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL((event.notification.data && event.notification.data.url) || scopeUrl.href, scopeUrl)
  // Ruta dentro de la app ('/mensajes'); los avisos antiguos traían la ruta tras '#'
  let to = target.hash.startsWith('#/') ? target.hash.slice(1) : target.pathname.slice(scopeUrl.pathname.length - 1) + target.search
  if (!to.startsWith('/')) to = '/'
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const w of wins) {
        if (w.url.startsWith(scopeUrl.href)) {
          await w.focus()
          w.postMessage({ type: 'im:navigate', to })
          return
        }
      }
      await self.clients.openWindow(new URL(to.slice(1), scopeUrl).href)
    })(),
  )
})

// Notificaciones push (llegan aunque la web esté cerrada). Las envía la función «notify» de Supabase.
self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    d = { title: 'IslaMercado', body: event.data ? event.data.text() : '' }
  }
  const to = typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/'
  event.waitUntil(
    (async () => {
      // Si IslaMercado está abierto y a la vista, el aviso ya aparece dentro de la web
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (wins.some((w) => w.url.startsWith(scopeUrl.href) && w.visibilityState === 'visible' && w.focused)) {
        wins.forEach((w) => w.postMessage({ type: 'im:refresh' }))
        return
      }
      await self.registration.showNotification(d.title || 'IslaMercado', {
        body: d.body || '',
        tag: d.tag || to,
        renotify: true,
        icon: new URL('icons/icon-192.png', scopeUrl).href,
        badge: new URL('icons/icon-192.png', scopeUrl).href,
        data: { url: new URL(to.slice(1), scopeUrl).href },
      })
    })(),
  )
})

// El navegador renovó la suscripción: la web la volverá a guardar al abrirse (syncPushSubscription)
self.addEventListener('pushsubscriptionchange', () => {})
