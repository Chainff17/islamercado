import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Download, PlayCircle, Sparkles, X } from 'lucide-react'
import { useInstall } from '../lib/install'

/**
 * Guía interactiva: la primera vez que alguien entra a la portada, un foco animado recorre
 * los botones reales del encabezado explicando para qué sirve cada uno.
 * Se puede repetir desde /ayuda o con el evento `im:start-tour`.
 */

const DONE_KEY = 'im_tour_done'

interface Step {
  target?: string // valor de data-tour; sin target = tarjeta centrada
  title: string
  body: string
}

const STEPS: Step[] = [
  {
    title: '¡Bienvenido a IslaMercado!',
    body: 'Compra y vende en toda Cuba. Te enseñamos lo principal en 30 segundos.',
  },
  { target: 'search', title: 'Busca lo que necesites', body: 'Escribe qué buscas: “motorina”, “celular”, “nevera”… y pulsa Enter.' },
  { target: 'cats', title: 'Explora por categorías', body: 'Electrónica, hogar, vehículos, ropa… todo ordenado para encontrarlo rápido.' },
  { target: 'province', title: 'Elige tu provincia', body: 'Ve solo los anuncios cerca de ti, de Pinar del Río a Guantánamo.' },
  { target: 'ahorro', title: 'Modo ahorro de datos', body: 'Actívalo para cargar fotos más livianas y gastar menos megas.' },
  { target: 'cart', title: 'Tu carrito', body: 'Junta productos de un vendedor y haz el pedido de una vez. Pagas como acuerden: Transfermóvil, Zelle o efectivo.' },
  { target: 'bell', title: 'Avisos al instante', body: 'Mensajes nuevos, ventas por confirmar, preguntas y anuncios nuevos de tus alertas («Avísame» en cualquier búsqueda).' },
  { target: 'account', title: 'Tu cuenta', body: 'Perfil, compras, ventas, mensajes, favoritos, alertas y tu enlace para invitar vendedores (te regalamos 1 mes).' },
  { target: 'publish', title: '¿Quieres vender?', body: 'Publica tu anuncio con fotos desde aquí. Los 3 primeros anuncios son gratis; si vendes más, hay planes desde 5 USD al mes.' },
  { title: 'Lleva IslaMercado en tu teléfono', body: '' },
]

const PAD = 8

function findTarget(name?: string): HTMLElement | null {
  if (!name) return null
  const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`))
  return els.find((el) => {
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'
  }) ?? null
}

export function startTour() {
  window.dispatchEvent(new Event('im:start-tour'))
}

export default function Tour() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { canPrompt, installed, install } = useInstall()
  const [active, setActive] = useState(false)
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const primaryRef = useRef<HTMLButtonElement>(null)

  // Inicio automático: primera visita, en la portada
  useEffect(() => {
    if (pathname !== '/' || localStorage.getItem(DONE_KEY)) return
    const t = window.setTimeout(() => {
      if (!localStorage.getItem(DONE_KEY)) {
        setI(0)
        setActive(true)
      }
    }, 1400)
    return () => window.clearTimeout(t)
  }, [pathname])

  // Inicio manual (botón «Repetir la guía»)
  useEffect(() => {
    const onStart = () => {
      if (window.location.pathname !== import.meta.env.BASE_URL) navigate('/')
      window.scrollTo({ top: 0 })
      window.setTimeout(() => {
        setI(0)
        setActive(true)
      }, 350)
    }
    window.addEventListener('im:start-tour', onStart)
    return () => window.removeEventListener('im:start-tour', onStart)
  }, [navigate])

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('im:tour', { detail: active }))
    if (active) document.documentElement.classList.add('tour-open')
    else document.documentElement.classList.remove('tour-open')
  }, [active])

  const finish = useCallback(() => {
    localStorage.setItem(DONE_KEY, '1')
    setActive(false)
  }, [])

  const step = STEPS[i]

  // Posición del foco: se recalcula al cambiar de paso, al hacer scroll o al girar el teléfono
  useLayoutEffect(() => {
    if (!active) return
    let raf = 0
    const measure = () => {
      const el = findTarget(step.target)
      setRect(el ? el.getBoundingClientRect() : null)
    }
    const el = findTarget(step.target)
    if (el) {
      const r = el.getBoundingClientRect()
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center' })
    }
    measure()
    const onChange = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(measure)
    }
    window.addEventListener('resize', onChange)
    window.addEventListener('scroll', onChange, true)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onChange)
      window.removeEventListener('scroll', onChange, true)
    }
  }, [active, i, step.target])

  // Teclado: Esc cierra, flechas navegan
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight') setI((n) => Math.min(n + 1, STEPS.length - 1))
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(n - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, finish])

  useEffect(() => {
    if (active) primaryRef.current?.focus({ preventScroll: true })
  }, [active, i])

  if (!active) return null

  const last = i === STEPS.length - 1
  const hole = rect
    ? { top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }
    : null

  // Tarjeta: debajo del elemento si cabe; si no, encima. Centrada si no hay elemento.
  const vw = window.innerWidth
  const vh = window.innerHeight
  const cardW = Math.min(340, vw - 24)
  let cardStyle: CSSProperties
  let arrow: 'up' | 'down' | null = null
  let arrowLeft = 0
  if (hole) {
    const left = Math.max(12, Math.min(hole.left + hole.width / 2 - cardW / 2, vw - cardW - 12))
    arrowLeft = Math.max(18, Math.min(hole.left + hole.width / 2 - left, cardW - 18))
    const below = hole.top + hole.height + 14
    if (below + 200 < vh) {
      cardStyle = { top: below, left, width: cardW }
      arrow = 'up'
    } else {
      cardStyle = { bottom: vh - hole.top + 14, left, width: cardW }
      arrow = 'down'
    }
  } else {
    cardStyle = { top: '50%', left: '50%', width: Math.min(400, vw - 24), transform: 'translate(-50%, -50%)' }
  }

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Guía de IslaMercado">
      {/* Capa oscura con hueco animado sobre el botón explicado */}
      {hole ? (
        <div className="tour-hole" style={hole}>
          <span className="tour-pulse" />
        </div>
      ) : (
        <div className="tour-dim" />
      )}
      <div className="tour-catch" onClick={finish} />

      <div ref={cardRef} key={i} className={`tour-card ${hole ? '' : 'tour-card-center'}`} style={cardStyle}>
        {arrow && <span className={`tour-arrow tour-arrow-${arrow}`} style={{ left: arrowLeft }} />}
        <button type="button" className="tour-x" onClick={finish} aria-label="Cerrar guía">
          <X size={16} />
        </button>

        {i === 0 && (
          <div className="tour-hero" aria-hidden>
            <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={56} height={56} />
          </div>
        )}
        <h3 className="tour-title">{step.title}</h3>

        {last ? (
          <div className="tour-body">
            {installed ? (
              <p>¡Ya usas IslaMercado como app! Mira las guías animadas cuando quieras aprender algo nuevo.</p>
            ) : (
              <p>Instálala en tu pantalla de inicio o en el escritorio del ordenador: abre al momento, gasta menos datos y te avisa de mensajes.</p>
            )}
            <div className="tour-final-actions">
              {!installed && canPrompt && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={async () => {
                    await install()
                    finish()
                  }}
                >
                  <Download size={15} /> Instalar ahora
                </button>
              )}
              {!installed && !canPrompt && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    finish()
                    navigate('/ayuda?tema=instalar')
                  }}
                >
                  <PlayCircle size={15} /> Ver cómo instalarla
                </button>
              )}
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  finish()
                  navigate('/ayuda')
                }}
              >
                <Sparkles size={15} /> Guías animadas
              </button>
            </div>
          </div>
        ) : (
          <p className="tour-body">{step.body}</p>
        )}

        <div className="tour-foot">
          <div className="tour-dots" aria-label={`Paso ${i + 1} de ${STEPS.length}`}>
            {STEPS.map((_, n) => (
              <button
                key={n}
                type="button"
                className={`tour-dot ${n === i ? 'is-on' : ''}`}
                onClick={() => setI(n)}
                aria-label={`Ir al paso ${n + 1}`}
              />
            ))}
          </div>
          <div className="tour-nav">
            {i === 0 ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={finish}>
                Saltar
              </button>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setI(i - 1)} aria-label="Anterior">
                <ArrowLeft size={15} />
              </button>
            )}
            <button
              ref={primaryRef}
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => (last ? finish() : setI(i + 1))}
            >
              {i === 0 ? 'Empezar' : last ? 'Terminar' : 'Siguiente'} {!last && <ArrowRight size={15} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
