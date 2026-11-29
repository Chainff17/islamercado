import type { Listing } from './types'
import { formatPrice } from './format'

/** Dirección pública de la web (funciona igual en GitHub Pages o en un dominio propio) */
export function siteBase(): string {
  // La web se compila con rutas relativas (BASE_URL = './'): se toma la carpeta de la página actual
  const path = location.pathname.replace(/[^/]*$/, '')
  return `${location.origin}${path}`
}

export function listingUrl(id: string, ref = 'compartir'): string {
  return `${siteBase()}#/publicacion/${id}?ref=${ref}`
}

export function shareText(l: Pick<Listing, 'title' | 'price_usd' | 'currency' | 'price_period' | 'province'>): string {
  return `${l.title} — ${formatPrice(l.price_usd, l.currency, l.price_period)} en ${l.province}. Míralo en IslaMercado:`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Navegadores antiguos o sin permiso del portapapeles
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

/** Menú nativo de compartir del teléfono; si no existe, copia el enlace. Devuelve 'shared' | 'copied' | 'failed' */
export async function shareListing(l: Pick<Listing, 'id' | 'title' | 'price_usd' | 'currency' | 'price_period' | 'province'>): Promise<'shared' | 'copied' | 'failed'> {
  const url = listingUrl(l.id)
  const text = shareText(l)
  if (navigator.share) {
    try {
      await navigator.share({ title: l.title, text, url })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'failed'
    }
  }
  const ok = await copyText(`${text} ${url}`)
  if (ok) window.alert('Enlace copiado. Pégalo donde quieras compartirlo.')
  return ok ? 'copied' : 'failed'
}
