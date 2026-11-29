import { useEffect, useState } from 'react'
import { Download, Share, X } from 'lucide-react'

/** Evento no estándar de Chrome/Edge/Android para instalar la PWA. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'im_install_dismissed'
const VISITS_KEY = 'im_visits'
const DISMISS_DAYS = 30

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function recentlyDismissed() {
  const t = Number(localStorage.getItem(DISMISS_KEY) || 0)
  return Date.now() - t < DISMISS_DAYS * 86400000
}

/** Banner discreto para instalar IslaMercado como app (Android/escritorio) o instrucciones en iPhone. */
export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [ios, setIos] = useState(false)
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    if (isStandalone() || recentlyDismissed()) return
    const visits = Number(localStorage.getItem(VISITS_KEY) || 0) + 1
    localStorage.setItem(VISITS_KEY, String(visits))

    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
      setHidden(false)
    }
    const onInstalled = () => {
      setHidden(true)
      setDeferred(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)

    // iPhone/iPad en Safari: no hay botón de instalar, se explica cómo hacerlo (a partir de la 2.ª visita)
    const ua = navigator.userAgent
    const isIos = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
    const isSafari = /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua)
    if (isIos && isSafari && visits >= 2) {
      setIos(true)
      setHidden(false)
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
    setHidden(true)
  }

  async function install() {
    if (!deferred) return
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    if (outcome === 'dismissed') localStorage.setItem(DISMISS_KEY, String(Date.now()))
    setDeferred(null)
    setHidden(true)
  }

  if (hidden || (!deferred && !ios)) return null
  return (
    <div className="install-banner" role="dialog" aria-label="Instalar IslaMercado">
      <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={40} height={40} />
      <div className="install-text">
        <strong>Instala IslaMercado</strong>
        {ios ? (
          <span>
            Toca <Share size={13} aria-label="Compartir" /> y luego «Añadir a pantalla de inicio». Abre más rápido y gasta menos
            datos.
          </span>
        ) : (
          <span>Ábrela desde tu pantalla de inicio: más rápida, gasta menos datos y te avisa de mensajes.</span>
        )}
      </div>
      {!ios && (
        <button type="button" className="btn btn-primary btn-sm" onClick={install}>
          <Download size={15} /> Instalar
        </button>
      )}
      <button type="button" className="install-close" onClick={dismiss} aria-label="Ahora no">
        <X size={16} />
      </button>
    </div>
  )
}
