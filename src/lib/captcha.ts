/**
 * Protección anti-bots (Cloudflare Turnstile) para registro, inicio de sesión y recuperación.
 *
 * Cómo activarla:
 *  1. Crea un sitio gratis en https://dash.cloudflare.com → Turnstile (dominio: chainff17.github.io).
 *  2. Pega aquí la «Site Key» (es pública) o defínela como VITE_TURNSTILE_SITE_KEY.
 *  3. Publica la web y DESPUÉS, en Supabase → Authentication → Attack Protection, activa
 *     «Enable Captcha protection», proveedor Turnstile, con la «Secret Key».
 * Si activas el paso 3 antes que el 2, nadie podrá entrar ni registrarse.
 */
const PUBLIC_TURNSTILE_SITE_KEY = ''

export const CAPTCHA_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim() || PUBLIC_TURNSTILE_SITE_KEY

export const CAPTCHA_ENABLED = CAPTCHA_SITE_KEY !== ''

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  reset: (id?: string) => void
  remove: (id?: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let loader: Promise<TurnstileApi> | null = null

export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (loader) return loader
  loader = new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT_SRC
    s.async = true
    s.defer = true
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('captcha')))
    s.onerror = () => {
      loader = null
      reject(new Error('No se pudo cargar la verificación anti-bots. Revisa tu conexión y recarga la página.'))
    }
    document.head.appendChild(s)
  })
  return loader
}
