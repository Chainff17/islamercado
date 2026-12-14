import { useEffect, useState, type FormEvent } from 'react'
import { Check, CheckCheck, Handshake, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatPrice } from '../lib/format'
import type { Message } from '../lib/types'

export const CHAT_BUCKET = 'chat-images'

/** URLs firmadas (1 h) de las fotos privadas del chat; se piden en lote y se recuerdan. */
const signed = new Map<string, string>()
export function useSignedImages(paths: string[]): Record<string, string> {
  const key = paths.join('|')
  const [urls, setUrls] = useState<Record<string, string>>(() => Object.fromEntries(paths.filter((p) => signed.has(p)).map((p) => [p, signed.get(p)!])))
  useEffect(() => {
    const missing = paths.filter((p) => !signed.has(p))
    const known = Object.fromEntries(paths.filter((p) => signed.has(p)).map((p) => [p, signed.get(p)!]))
    if (!missing.length) return setUrls(known)
    let alive = true
    supabase.storage
      .from(CHAT_BUCKET)
      .createSignedUrls(missing, 3600)
      .then(({ data }) => {
        for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(d.path, d.signedUrl)
        if (alive) setUrls(Object.fromEntries(paths.filter((p) => signed.has(p)).map((p) => [p, signed.get(p)!])))
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return urls
}

const STATUS: Record<string, string> = {
  pending: 'Esperando respuesta',
  accepted: 'Aceptada',
  rejected: 'Rechazada',
  countered: 'Contraofertada',
  withdrawn: 'Reemplazada',
}

/** Tarjeta de oferta dentro del chat, con Aceptar / Contraofertar / Rechazar para quien la recibe. */
export function OfferCard({ m, mine, listPrice, onDone }: { m: Message; mine: boolean; listPrice?: number; onDone: () => void }) {
  const [counter, setCounter] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const amount = Number(m.offer_amount)
  const pct = listPrice && listPrice > 0 ? Math.round((1 - amount / listPrice) * 100) : 0
  const canAnswer = !mine && m.offer_status === 'pending'

  async function respond(action: 'accept' | 'reject' | 'counter', value?: number) {
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('respond_offer', { p_message: m.id, p_action: action, p_amount: value ?? null })
    setBusy(false)
    if (error) return setErr(error.message)
    setCounter(null)
    onDone()
  }

  function submitCounter(e: FormEvent) {
    e.preventDefault()
    const v = Number(counter)
    if (!Number.isFinite(v) || v <= 0) return setErr('Escribe un precio válido.')
    void respond('counter', v)
  }

  return (
    <div className={`offer-card is-${m.offer_status} ${mine ? 'is-mine' : ''}`}>
      <div className="offer-top">
        <Handshake size={16} />
        <span>{m.offer_parent ? (mine ? 'Tu contraoferta' : 'Contraoferta') : mine ? 'Tu oferta' : 'Te hacen una oferta'}</span>
      </div>
      <div className="offer-amount">
        {formatPrice(amount, m.offer_currency ?? 'USD')}
        {pct > 0 && <small>−{pct}% del precio</small>}
      </div>
      <div className="offer-status">{STATUS[m.offer_status ?? 'pending']}</div>
      {canAnswer && counter === null && (
        <div className="offer-actions">
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => respond('accept')}>
            <Check size={14} /> Aceptar
          </button>
          <button type="button" className="btn btn-light btn-sm" disabled={busy} onClick={() => setCounter('')}>
            Contraofertar
          </button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => respond('reject')} aria-label="Rechazar">
            <X size={14} /> Rechazar
          </button>
        </div>
      )}
      {canAnswer && counter !== null && (
        <form className="offer-counter" onSubmit={submitCounter}>
          <input type="number" min="1" step="any" inputMode="decimal" autoFocus placeholder={`Tu precio (${m.offer_currency})`} value={counter} onChange={(e) => setCounter(e.target.value)} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Enviar</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCounter(null)}>Cancelar</button>
        </form>
      )}
      {err && <div className="offer-err">{err}</div>}
    </div>
  )
}

export function SeenMark({ read }: { read: boolean }) {
  return read ? (
    <span className="msg-seen" title="Visto">
      <CheckCheck size={13} /> Visto
    </span>
  ) : (
    <span className="msg-seen is-sent" title="Enviado">
      <Check size={13} />
    </span>
  )
}

export const QUICK_BUYER = ['¿Sigue disponible?', '¿Cuál es el último precio?', '¿Dónde lo puedo ver?', '¿Hace entrega a domicilio?', '¿Acepta transferencia?']
export const QUICK_SELLER = ['Sí, sigue disponible 👍', 'El precio es fijo', 'Puedo entregarlo mañana', 'Te lo aparto hasta mañana', 'Escríbeme por WhatsApp']
