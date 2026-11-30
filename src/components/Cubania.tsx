import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { PROVINCES } from '../lib/cuba'
import { CUBA_PATH, CUBA_VIEWBOX, PROVINCE_POINTS } from '../lib/cubaShape'
import { PROVINCE_NICKNAMES, dichoDelDia } from '../lib/cubania'

/** Banderita cubana (SVG, sin depender de emojis del sistema). */
export function CubanFlag({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={`cu-flag ${className}`} width={size} height={size / 2} viewBox="0 0 20 10" role="img" aria-label="Bandera de Cuba">
      <rect width="20" height="10" fill="#fff" />
      <rect y="0" width="20" height="2" fill="#002a8f" />
      <rect y="4" width="20" height="2" fill="#002a8f" />
      <rect y="8" width="20" height="2" fill="#002a8f" />
      <path d="M0 0 L8.66 5 L0 10 Z" fill="#cb1515" />
      <path
        d="M2.89 3.50 L3.24 4.51 L4.31 4.54 L3.46 5.19 L3.77 6.21 L2.89 5.60 L2.01 6.21 L2.32 5.19 L1.46 4.54 L2.53 4.51 Z"
        fill="#fff"
      />
    </svg>
  )
}

/** Tira decorativa de losas hidráulicas habaneras. */
export function TileStrip({ className = '' }: { className?: string }) {
  return <div className={`tile-strip ${className}`} aria-hidden="true" />
}

/** «Dicho del día»: un refrán cubano distinto cada día. */
export function DichoDelDia({ className = '' }: { className?: string }) {
  return (
    <p className={`dicho ${className}`}>
      <span className="dicho-label">Dicho del día</span>
      <span className="dicho-text">«{dichoDelDia()}»</span>
    </p>
  )
}

/** Mapa ilustrado de Cuba con las 16 provincias y su apodo. */
export function ProvinceExplorer({ current }: { current?: string }) {
  const [hover, setHover] = useState<string | null>(null)
  const active = hover ?? current ?? null
  const pt = active ? PROVINCE_POINTS[active] : null
  // La etiqueta se coloca a la izquierda si el punto está en el extremo oriental
  const labelLeft = pt ? pt[0] > 760 : false

  return (
    <div className="prov-explorer">
      <div className="prov-map-wrap">
        <svg className="prov-map" viewBox={CUBA_VIEWBOX} role="img" aria-label="Mapa de Cuba con sus provincias">
          <defs>
            <pattern id="prov-sea" width="22" height="12" patternUnits="userSpaceOnUse">
              <path d="M0 8 q5.5 -5 11 0 t11 0" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.35" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="1000" height="349" fill="url(#prov-sea)" className="prov-sea" />
          <path d={CUBA_PATH} className="prov-land" />
          {PROVINCES.map((p) => {
            const [x, y] = PROVINCE_POINTS[p]
            const on = active === p
            return (
              <Link
                key={p}
                to={`/buscar?provincia=${encodeURIComponent(p)}`}
                aria-label={`${p}: ${PROVINCE_NICKNAMES[p]}`}
                onMouseEnter={() => setHover(p)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(p)}
                onBlur={() => setHover(null)}
              >
                <circle cx={x} cy={y} r={on ? 15 : 10} className={`prov-dot-halo ${on ? 'is-on' : ''}`} />
                <circle cx={x} cy={y} r={on ? 7 : 5.5} className={`prov-dot ${on ? 'is-on' : ''}`} />
              </Link>
            )
          })}
          {active && pt && (
            <g className="prov-label" transform={`translate(${pt[0] + (labelLeft ? -18 : 18)} ${Math.max(28, Math.min(pt[1], 300))})`}>
              <text textAnchor={labelLeft ? 'end' : 'start'} y="-4" className="prov-label-name">{active}</text>
              <text textAnchor={labelLeft ? 'end' : 'start'} y="20" className="prov-label-nick">{PROVINCE_NICKNAMES[active]}</text>
            </g>
          )}
        </svg>
        <span className="prov-compass" aria-hidden="true">N</span>
      </div>
      <ul className="prov-list">
        {PROVINCES.map((p) => (
          <li key={p}>
            <Link
              to={`/buscar?provincia=${encodeURIComponent(p)}`}
              className={`prov-item ${active === p ? 'is-on' : ''} ${current === p ? 'is-current' : ''}`}
              onMouseEnter={() => setHover(p)}
              onMouseLeave={() => setHover(null)}
            >
              <MapPin size={14} strokeWidth={2} />
              <span>
                <strong>{p}</strong>
                <em>{PROVINCE_NICKNAMES[p]}</em>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
