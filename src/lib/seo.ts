import { useEffect } from 'react'

export const SITE_NAME = 'IslaMercado'
const DEFAULT_TITLE = 'IslaMercado · Compra y vende en toda Cuba'

function setMeta(selector: string, attr: 'content' | 'href', value: string) {
  const el = document.head.querySelector(selector)
  if (el) el.setAttribute(attr, value)
}

/**
 * Título, descripción y enlace canónico de la página actual (pestaña del navegador y Google).
 * Al salir de la página se restauran los valores generales del sitio.
 */
export function usePageMeta(title: string | null | undefined, description?: string | null, image?: string | null) {
  useEffect(() => {
    if (!title) return
    const prev = {
      title: document.title,
      desc: document.head.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
      canonical: document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
    }
    const full = `${title} · ${SITE_NAME}`
    const url = `${location.origin}${location.pathname}`
    document.title = full
    setMeta('link[rel="canonical"]', 'href', url)
    setMeta('meta[property="og:url"]', 'content', url)
    setMeta('meta[property="og:title"]', 'content', full)
    setMeta('meta[name="twitter:title"]', 'content', full)
    if (description) {
      const d = description.replace(/\s+/g, ' ').trim().slice(0, 160)
      setMeta('meta[name="description"]', 'content', d)
      setMeta('meta[property="og:description"]', 'content', d)
      setMeta('meta[name="twitter:description"]', 'content', d)
    }
    if (image) {
      setMeta('meta[property="og:image"]', 'content', image)
      setMeta('meta[name="twitter:image"]', 'content', image)
    }
    return () => {
      document.title = prev.title.includes(full) ? DEFAULT_TITLE : prev.title
      setMeta('meta[name="description"]', 'content', prev.desc)
      setMeta('link[rel="canonical"]', 'href', prev.canonical)
    }
  }, [title, description, image])
}
