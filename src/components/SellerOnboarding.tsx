import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bell, Camera, Check, Phone, Share2, UserRound, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useSeller } from '../context/SellerContext'
import { notificationsSupported } from './LiveNotifications'

const DISMISS_KEY = 'im_onboarding_hidden'

interface Step {
  id: string
  Icon: typeof Check
  title: string
  hint: string
  done: boolean
  to: string
  cta: string
}

/** Pasos para empezar a vender (se marcan solos según el estado de la cuenta). */
function useSteps(): { steps: Step[]; done: number; hasListings: boolean } {
  const { status, limitsPlan } = useSeller()
  const listings = (status?.active_listings ?? 0) + (status?.review_listings ?? 0)
  const notif = notificationsSupported() && typeof Notification !== 'undefined' && Notification.permission === 'granted'
  const steps: Step[] = [
    { id: 'cuenta', Icon: UserRound, title: 'Crea tu cuenta', hint: 'Listo, ya eres parte de IslaMercado.', done: true, to: '/perfil', cta: 'Ver perfil' },
    {
      id: 'telefono',
      Icon: Phone,
      title: 'Pon tu teléfono o WhatsApp',
      hint: 'Los compradores lo necesitan para escribirte. Es obligatorio para publicar.',
      done: !!status?.has_phone,
      to: '/perfil',
      cta: 'Añadir teléfono',
    },
    {
      id: 'anuncio',
      Icon: Camera,
      title: 'Publica tu primer anuncio',
      hint: `Una foto, el precio y la provincia. ${limitsPlan && Number(limitsPlan.price_usd) === 0 ? `Gratis hasta ${limitsPlan.max_listings ?? 3} anuncios.` : ''}`,
      done: listings > 0,
      to: '/publicar',
      cta: 'Publicar',
    },
    {
      id: 'compartir',
      Icon: Share2,
      title: 'Compártelo en tus grupos',
      hint: 'Mándalo por WhatsApp, Telegram o Facebook: así lo ve mucha más gente.',
      done: false,
      to: '/mis-publicaciones',
      cta: 'Compartir',
    },
    {
      id: 'avisos',
      Icon: Bell,
      title: 'Activa los avisos',
      hint: 'Entérate al momento cuando alguien te escriba o te haga un pedido.',
      done: notif,
      to: '/perfil#avisos',
      cta: 'Activar',
    },
  ]
  // «Compartir» solo tiene sentido cuando ya hay un anuncio: se da por hecho al tener uno y avisos activos
  steps[3].done = listings > 0 && notif
  return { steps, done: steps.filter((s) => s.done).length, hasListings: listings > 0 }
}

/** Guía completa (Mis anuncios vacío). */
export function SellerOnboarding() {
  const { steps, done } = useSteps()
  const next = steps.find((s) => !s.done)
  return (
    <div className="panel onboarding">
      <div className="onboarding-head">
        <div>
          <span className="kicker">Empieza a vender</span>
          <h2>Tu puesto en 5 pasos</h2>
          <p className="muted small">Te toma menos de 5 minutos. Los pasos se marcan solos cuando los completas.</p>
        </div>
        <div className="onboarding-progress" aria-label={`${done} de ${steps.length} pasos`}>
          <svg viewBox="0 0 36 36">
            <circle cx="18" cy="18" r="15.5" className="ob-track" />
            <circle cx="18" cy="18" r="15.5" className="ob-bar" strokeDasharray={`${(done / steps.length) * 97.4} 97.4`} />
          </svg>
          <span>
            {done}/{steps.length}
          </span>
        </div>
      </div>
      <ol className="onboarding-steps">
        {steps.map((s) => (
          <li key={s.id} className={`${s.done ? 'is-done' : ''} ${next?.id === s.id ? 'is-next' : ''}`}>
            <span className="ob-icon">{s.done ? <Check size={16} strokeWidth={2.6} /> : <s.Icon size={16} strokeWidth={1.9} />}</span>
            <span className="ob-text">
              <strong>{s.title}</strong>
              <span className="muted small">{s.hint}</span>
            </span>
            {!s.done && (
              <Link to={s.to} className={`btn btn-sm ${next?.id === s.id ? 'btn-primary' : 'btn-light'}`}>
                {s.cta}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Aviso corto en la portada para cuentas que aún no han publicado nada. */
export function OnboardingBanner() {
  const { user, profile } = useAuth()
  const { status, isAdmin, canSell, loading } = useSeller()
  const { steps, done, hasListings } = useSteps()
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })
  if (!user || loading || !status || isAdmin || !canSell || hasListings || hidden) return null
  const next = steps.find((s) => !s.done)!
  const name = profile?.username?.split(' ')[0]
  const close = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* modo privado */
    }
    setHidden(true)
  }
  return (
    <div className="onboarding-banner">
      <div className="ob-banner-text">
        <strong>¿Qué bolá{name ? `, ${name}` : ''}? ¿Tienes algo pa’ vender?</strong>
        <span>
          Publica gratis en minutos · {done} de {steps.length} pasos listos · siguiente: <em>{next.title.toLowerCase()}</em>
        </span>
      </div>
      <Link to="/mis-publicaciones" className="btn btn-primary btn-sm">
        Empezar <ArrowRight size={15} />
      </Link>
      <button type="button" className="ob-close" onClick={close} aria-label="Ocultar">
        <X size={16} />
      </button>
    </div>
  )
}
