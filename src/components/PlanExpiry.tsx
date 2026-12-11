import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CalendarClock, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useSeller } from '../context/SellerContext'
import { effectiveStatus } from '../lib/plans'

/** Días antes del vencimiento en los que se avisa */
const WARN_DAYS = 5
/** Durante cuántos días después de vencer se sigue recordando */
const EXPIRED_DAYS = 30
const DAY = 86_400_000

const fmt = (iso: string) => new Date(iso).toLocaleDateString('es-CU', { day: 'numeric', month: 'long' })

/**
 * Aviso para vendedores: el plan vence pronto o ya venció (sus anuncios dejan de verse).
 * Se puede cerrar; vuelve a salir al día siguiente. No sale si ya hay una renovación en revisión.
 */
export default function PlanExpiryNotice() {
  const { user } = useAuth()
  const { status, plans } = useSeller()
  const { pathname } = useLocation()
  const today = new Date().toISOString().slice(0, 10)
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem('im_plan_notice') ?? ''
    } catch {
      return ''
    }
  })

  if (!user || !status || status.pending || pathname.startsWith('/planes')) return null

  const now = Date.now()
  let kind: 'soon' | 'expired' | null = null
  let sub = status.subscription
  let days = 0

  if (sub?.expires_at) {
    days = Math.ceil((new Date(sub.expires_at).getTime() - now) / DAY)
    if (days <= WARN_DAYS) kind = 'soon'
  } else if (status.last?.expires_at && effectiveStatus(status.last) === 'expired') {
    // Venció de verdad (no fue cancelado ni rechazado) hace poco
    const since = now - new Date(status.last.expires_at).getTime()
    if (since < EXPIRED_DAYS * DAY) {
      kind = 'expired'
      sub = status.last
    }
  }
  if (!kind || !sub?.expires_at) return null

  const key = `${sub.id}:${kind}:${today}`
  if (dismissed === key) return null

  const planName = plans.find((p) => p.id === sub!.plan_id)?.name ?? sub.plan_id
  const listings = status.active_listings ?? 0
  const close = () => {
    try {
      localStorage.setItem('im_plan_notice', key)
    } catch {
      /* modo privado */
    }
    setDismissed(key)
  }

  return (
    <div className={`global-notice plan-notice ${kind === 'expired' ? 'notice-danger' : 'notice-warn'}`} role="status">
      <CalendarClock size={18} />
      <span>
        {kind === 'soon' ? (
          <>
            <strong>
              Tu plan {planName} vence {days <= 0 ? 'hoy' : days === 1 ? 'mañana' : `en ${days} días`}
            </strong>{' '}
            ({fmt(sub.expires_at)}). Renuévalo para que {listings > 3 ? `tus ${listings} anuncios sigan` : 'tus anuncios sigan'} visibles
            {listings > 3 ? ' (con el plan gratis solo quedan 3)' : ''}.
          </>
        ) : (
          <>
            <strong>Tu plan {planName} venció el {fmt(sub.expires_at)}.</strong> Ahora tienes el plan gratis: siguen visibles tus 3
            anuncios más recientes y el resto queda pausado. Renuévalo para volver a publicarlos todos.
          </>
        )}{' '}
        <Link to={`/planes?plan=${encodeURIComponent(sub.plan_id)}`} className="plan-notice-link">
          Renovar ahora
        </Link>
      </span>
      <button type="button" onClick={close} aria-label="Cerrar aviso">
        <X size={16} />
      </button>
    </div>
  )
}
