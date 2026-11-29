import { supabase } from './supabase'

/**
 * Estadísticas propias y anónimas (sin cookies de terceros ni servicios externos):
 *  - un identificador aleatorio por navegador (localStorage), que no se asocia a la cuenta
 *  - la página visitada (los identificadores de anuncios se guardan como «:id»)
 *  - de dónde llegó la persona: ?ref=video, ?ref=qr… o el sitio que la envió (facebook, whatsapp…)
 */
const SID_KEY = 'im_sid'
const SRC_KEY = 'im_src'

function sessionId(): string {
  let id = localStorage.getItem(SID_KEY)
  if (!id || !/^[a-z0-9]{8,40}$/.test(id)) {
    const bytes = crypto.getRandomValues(new Uint8Array(12))
    id = Array.from(bytes, (b) => (b % 36).toString(36)).join('')
    localStorage.setItem(SID_KEY, id)
  }
  return id
}

function cleanSource(v: string | null | undefined): string | null {
  const s = (v ?? '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40)
  return s || null
}

/** Origen de la visita: se calcula una vez por pestaña y se recuerda mientras dure */
export function visitSource(): string | null {
  try {
    const saved = sessionStorage.getItem(SRC_KEY)
    if (saved !== null) return saved || null
    const hashQuery = location.hash.includes('?') ? location.hash.slice(location.hash.indexOf('?')) : ''
    let src = cleanSource(new URLSearchParams(location.search).get('ref') ?? new URLSearchParams(hashQuery).get('ref'))
    if (!src && document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^(www|m|l|lm)\./, '')
      if (host && host !== location.hostname) {
        const known: Record<string, string> = { 'facebook.com': 'facebook', 'fb.com': 'facebook', 't.co': 'twitter', 'x.com': 'twitter', 'wa.me': 'whatsapp', 't.me': 'telegram', 'instagram.com': 'instagram', 'google.com': 'google', 'youtube.com': 'youtube' }
        src = cleanSource(known[host] ?? host.split('.').slice(-2, -1)[0] ?? host)
      }
    }
    sessionStorage.setItem(SRC_KEY, src ?? '')
    return src
  } catch {
    return null
  }
}

let last = ''
export function trackPage(path: string) {
  if (path === last) return
  last = path
  try {
    if (navigator.webdriver || /bot|crawl|spider|preview/i.test(navigator.userAgent)) return
    void supabase.rpc('track_visit', { p_session: sessionId(), p_path: path.slice(0, 120), p_source: visitSource() }).then(() => {}, () => {})
  } catch {
    /* estadísticas: nunca deben romper la web */
  }
}
