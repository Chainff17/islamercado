import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

/**
 * Reproductor de mini-animaciones de ayuda.
 * Cada paso muestra una "pantalla" y mueve un dedo (o cursor) hasta el botón que hay que tocar;
 * al final del paso se ve el toque y se pasa al siguiente. Hecho solo con CSS + React:
 * no descarga vídeos, así que casi no gasta datos.
 *
 * - Se reproduce solo cuando está a la vista (ahorra batería).
 * - Con «reducir movimiento» activado en el sistema no se reproduce sola.
 */

export interface DemoStep {
  caption: string
  /** Dónde toca el dedo, en % de la pantalla [x, y]. Sin valor: no hay toque en este paso. */
  tap?: [number, number]
  /** Duración del paso en ms (por defecto 2800). */
  dur?: number
}

interface Props {
  steps: DemoStep[]
  frame?: 'phone' | 'desktop'
  label: string
  render: (step: number) => ReactNode
}

const DEFAULT_DUR = 2800

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export default function DemoPlayer({ steps, frame = 'phone', label, render }: Props) {
  const [step, setStep] = useState(0)
  const [tapping, setTapping] = useState(false)
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  const [visible, setVisible] = useState(false)
  const [cycle, setCycle] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)

  // Solo animar cuando se ve en pantalla
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return setVisible(true)
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const running = playing && visible
  const cur = steps[step]
  const dur = cur.dur ?? DEFAULT_DUR

  useEffect(() => {
    setTapping(false)
    if (!running) return
    const tapAt = window.setTimeout(() => cur.tap && setTapping(true), Math.max(dur - 750, 600))
    const next = window.setTimeout(() => {
      setTapping(false)
      setStep((s) => {
        if (s + 1 >= steps.length) {
          setCycle((c) => c + 1)
          return 0
        }
        return s + 1
      })
    }, dur)
    return () => {
      window.clearTimeout(tapAt)
      window.clearTimeout(next)
    }
  }, [step, running, dur, cur.tap, steps.length])

  function goTo(n: number) {
    setStep(n)
    setTapping(false)
  }

  const finger = cur.tap
  return (
    <div className={`demo demo-${frame}`} ref={rootRef}>
      <div className="demo-stage">
        <div className={`demo-frame demo-frame-${frame}`} aria-hidden="true">
          {frame === 'phone' ? <span className="demo-notch" /> : <span className="demo-cam" />}
          <div className="demo-screen" key={cycle}>
            {render(step)}
            {finger && (
              <span
                className={`demo-finger ${frame === 'desktop' ? 'is-cursor' : ''} ${tapping ? 'is-tap' : ''}`}
                style={{ left: `${finger[0]}%`, top: `${finger[1]}%` }}
              >
                {frame === 'desktop' ? (
                  <svg viewBox="0 0 24 24" width="22" height="22">
                    <path d="M5 3l14 8-6 1.5L10 19z" fill="#29261f" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
                  </svg>
                ) : null}
              </span>
            )}
          </div>
        </div>
        <div className="demo-controls">
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pausar animación' : 'Reproducir animación'}>
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            type="button"
            onClick={() => {
              goTo(0)
              setCycle((c) => c + 1)
              setPlaying(true)
            }}
            aria-label="Repetir desde el principio"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      <ol className="demo-steps" aria-label={label}>
        {steps.map((s, n) => (
          <li key={n} className={n === step ? 'is-on' : n < step ? 'is-done' : ''}>
            <button type="button" onClick={() => goTo(n)}>
              <span className="demo-num">{n + 1}</span>
              <span className="demo-cap">{s.caption}</span>
            </button>
            {n === step && running && (
              <span className="demo-progress" key={`${cycle}-${step}`} style={{ animationDuration: `${s.dur ?? DEFAULT_DUR}ms` }} />
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
