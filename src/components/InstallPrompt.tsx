import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Share, X } from 'lucide-react'
import { useInstall } from '../lib/install'

const DISMISS_KEY = 'im_install_dismissed'
const VISITS_KEY = 'im_visits'
const DISMISS_DAYS = 30

function recentlyDismissed() {
  const t = Number(localStorage.getItem(DISMISS_KEY) || 0)
  return Date.now() - t < DISMISS_DAYS * 86400000
}

/** Banner discreto para instalar IslaMercado como app (Android/escritorio) o instrucciones en iPhone. */
export default function InstallPrompt() {
  const { canPrompt, installed, platform, install } = useInstall()
  const [visits, setVisits] = useState(0)
  const [dismissed, setDismissed] = useState(true)
  const [tourActive, setTourActive] = useState(false)

  useEffect(() => {
    const v = Number(localStorage.getItem(VISITS_KEY) || 0) + 1
    localStorage.setItem(VISITS_KEY, String(v))
    setVisits(v)
    setDismissed(recentlyDismissed())
    // No mostrar el banner encima de la guía interactiva
    const onTour = (e: Event) => setTourActive(!!(e as CustomEvent<boolean>).detail)
    window.addEventListener('im:tour', onTour)
    return () => window.removeEventListener('im:tour', onTour)
  }, [])

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const iosSafari = platform === 'ios' && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua)
  const showIos = iosSafari && visits >= 2

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
    setDismissed(true)
  }

  async function onInstall() {
    const ok = await install()
    if (!ok) dismiss()
  }

  if (installed || dismissed || tourActive || (!canPrompt && !showIos)) return null
  return (
    <div className="install-banner" role="dialog" aria-label="Instalar IslaMercado">
      <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={40} height={40} />
      <div className="install-text">
        <strong>Instala IslaMercado</strong>
        {canPrompt ? (
          <span>Ábrela desde tu pantalla de inicio: más rápida, gasta menos datos y te avisa de mensajes.</span>
        ) : (
          <span>
            Toca <Share size={13} aria-label="Compartir" /> y luego «Añadir a pantalla de inicio».{' '}
            <Link to="/ayuda?tema=instalar" onClick={dismiss}>
              Ver cómo
            </Link>
          </span>
        )}
      </div>
      {canPrompt && (
        <button type="button" className="btn btn-primary btn-sm" onClick={onInstall}>
          <Download size={15} /> Instalar
        </button>
      )}
      <button type="button" className="install-close" onClick={dismiss} aria-label="Ahora no">
        <X size={16} />
      </button>
    </div>
  )
}
