import { useEffect, useRef, useState } from 'react'
import { CAPTCHA_ENABLED, CAPTCHA_SITE_KEY, loadTurnstile, type TurnstileApi } from '../lib/captcha'

/**
 * Casilla anti-bots. No muestra nada si el CAPTCHA no está configurado.
 * Cambia `resetKey` después de cada envío: cada token solo sirve una vez.
 */
export function Captcha({ onToken, resetKey = 0 }: { onToken: (token: string | null) => void; resetKey?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const api = useRef<TurnstileApi | null>(null)
  const widget = useRef<string | null>(null)
  const cb = useRef(onToken)
  cb.current = onToken
  const [error, setError] = useState('')

  useEffect(() => {
    if (!CAPTCHA_ENABLED) return
    let cancelled = false
    loadTurnstile()
      .then((t) => {
        if (cancelled || !box.current) return
        api.current = t
        widget.current = t.render(box.current, {
          sitekey: CAPTCHA_SITE_KEY,
          language: 'es',
          appearance: 'interaction-only',
          callback: (token: string) => cb.current(token),
          'expired-callback': () => cb.current(null),
          'error-callback': () => {
            cb.current(null)
            setError('No pudimos comprobar que no eres un robot. Recarga la página e inténtalo de nuevo.')
          },
        })
      })
      .catch((e: Error) => setError(e.message))
    return () => {
      cancelled = true
      if (api.current && widget.current) api.current.remove(widget.current)
      widget.current = null
    }
  }, [])

  useEffect(() => {
    if (!resetKey || !api.current || !widget.current) return
    cb.current(null)
    api.current.reset(widget.current)
  }, [resetKey])

  if (!CAPTCHA_ENABLED) return null
  return (
    <div className="captcha-box">
      <div ref={box} />
      {error && <p className="field-hint error-text">{error}</p>}
    </div>
  )
}

/** Mensaje si el usuario intenta enviar antes de que el CAPTCHA termine */
export const CAPTCHA_WAIT = 'Espera un momento: estamos comprobando que no eres un robot.'
