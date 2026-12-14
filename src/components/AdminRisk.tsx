import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatPrice, timeAgo } from '../lib/format'
import { storageUrl } from '../lib/images'
import { LoadingBlock } from './Pagination'

export interface RiskRow {
  listing_id: string
  score: number
  flags: string[]
  details: {
    price?: { n: number; median: number; low: number; high: number; listing: number }
    phrases?: string[]
    own_duplicate?: { id: string; title: string }
    copied_from?: { id: string; title: string }
    phone_accounts?: number
  }
  computed_at: string
  reviewed_at: string | null
  listings?: {
    id: string
    title: string
    price_usd: number
    currency: string
    images: string[] | null
    status: string
    moderation_status: string
    seller_id: string
  } | null
}

const FLAG: Record<string, string> = {
  precio_muy_bajo: 'Precio muy por debajo de lo normal',
  precio_bajo: 'Precio bajo para lo que es',
  frases_estafa: 'Frases típicas de estafa',
  enlace_externo: 'Enlace externo',
  duplicado_propio: 'Repite otro anuncio suyo',
  copiado_de_otro: 'Texto copiado de otro vendedor',
  telefono_de_otra_cuenta: 'Teléfono usado por otra cuenta',
  cuenta_nueva: 'Cuenta nueva',
}

/** Convierte el patrón interno (expresión regular) en algo legible: «pago (por )?adelantado» → «pago por adelantado». */
function phrase(p: string): string {
  return p
    .replace(/\\[mM]/g, '')
    .replace(/\(([^()|]*)\)\?/g, '$1')
    .replace(/\(([^()|]*)\|[^()]*\)/g, '$1')
    .replace(/[?\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function riskLevel(score: number): 'alto' | 'medio' | 'bajo' {
  return score >= 50 ? 'alto' : score >= 25 ? 'medio' : 'bajo'
}

export function RiskBox({ r }: { r: RiskRow }) {
  const lvl = riskLevel(r.score)
  const d = r.details ?? {}
  return (
    <div className={`risk-box is-${lvl}`}>
      <div className="risk-head">
        <ShieldAlert size={16} />
        <strong>Riesgo {lvl}</strong>
        <span className="risk-score">{r.score}/100</span>
      </div>
      <ul>
        {r.flags.map((f) => (
          <li key={f}>
            {FLAG[f] ?? f}
            {f.startsWith('precio') && d.price && (
              <span className="muted">
                {' '}
                — {d.price.listing} USD frente a {d.price.low}–{d.price.high} USD habitual ({d.price.n} anuncios)
              </span>
            )}
            {f === 'frases_estafa' && d.phrases && <span className="muted"> — «{d.phrases.map(phrase).join('», «')}»</span>}
            {f === 'duplicado_propio' && d.own_duplicate && (
              <span className="muted">
                {' '}— <Link to={`/publicacion/${d.own_duplicate.id}`}>{d.own_duplicate.title}</Link>
              </span>
            )}
            {f === 'copiado_de_otro' && d.copied_from && (
              <span className="muted">
                {' '}— de <Link to={`/publicacion/${d.copied_from.id}`}>{d.copied_from.title}</Link>
              </span>
            )}
            {f === 'telefono_de_otra_cuenta' && d.phone_accounts ? <span className="muted"> — {d.phone_accounts} cuenta(s) más</span> : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Lista de anuncios con señales de riesgo (puntuación ≥ 25), aunque ya estén publicados. */
export function RiskList({ onError }: { onError: (m: string) => void }) {
  const [rows, setRows] = useState<RiskRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showReviewed, setShowReviewed] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase
      .from('listing_risk')
      .select('listing_id, score, flags, details, computed_at, reviewed_at, listings ( id, title, price_usd, currency, images, status, moderation_status, seller_id )')
      .gte('score', 25)
      .order('score', { ascending: false })
      .order('computed_at', { ascending: false })
      .limit(100)
    if (!showReviewed) q = q.is('reviewed_at', null)
    const { data, error } = await q
    if (error) onError(error.message)
    setRows((data ?? []) as unknown as RiskRow[])
    setLoading(false)
  }, [showReviewed, onError])

  useEffect(() => {
    load()
  }, [load])

  async function markReviewed(id: string) {
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('listing_risk').update({ reviewed_at: new Date().toISOString(), reviewed_by: u.user?.id ?? null }).eq('listing_id', id)
    if (error) return onError(error.message)
    load()
  }

  return (
    <div className="risk-list">
      <p className="muted small">
        El detector revisa cada anuncio al publicarlo o editarlo: precio frente a anuncios parecidos, frases típicas de estafa,
        enlaces, textos copiados, duplicados y teléfonos compartidos entre cuentas. Con 50 puntos o más el anuncio pasa
        automáticamente a revisión. Aquí ves todos los que tienen 25 o más.
      </p>
      <label className="check small">
        <input type="checkbox" checked={showReviewed} onChange={(e) => setShowReviewed(e.target.checked)} /> Mostrar también los ya revisados
      </label>
      {loading ? (
        <LoadingBlock />
      ) : rows.length === 0 ? (
        <div className="panel admin-empty">
          <ShieldAlert size={28} strokeWidth={1.4} />
          <p>No hay anuncios sospechosos. 🎉</p>
        </div>
      ) : (
        <div className="mod-list review-list">
          {rows.map((r) => (
            <div key={r.listing_id} className="panel mod-card risk-card">
              {r.listings?.images?.[0] ? <img src={storageUrl(r.listings.images[0], 160)} alt="" loading="lazy" /> : <div className="risk-noimg" />}
              <div>
                <div className="mod-card-head">
                  <Link to={`/publicacion/${r.listing_id}`} className="strong-link">
                    {r.listings?.title ?? 'Anuncio'}
                  </Link>
                  <span className="muted small">{timeAgo(r.computed_at)}</span>
                </div>
                {r.listings && (
                  <div className="review-meta">
                    <strong>{formatPrice(Number(r.listings.price_usd), r.listings.currency)}</strong>
                    <span className={`status-pill ${r.listings.moderation_status === 'approved' ? 'st-active' : 'st-review'}`}>
                      {r.listings.moderation_status === 'approved' ? 'Publicado' : r.listings.moderation_status === 'pending' ? 'En revisión' : 'Rechazado'}
                    </span>
                  </div>
                )}
                <RiskBox r={r} />
                <div className="admin-row-actions">
                  {!r.reviewed_at ? (
                    <button type="button" className="btn btn-light btn-sm" onClick={() => markReviewed(r.listing_id)}>
                      <CheckCircle2 size={14} /> Revisado, está bien
                    </button>
                  ) : (
                    <span className="muted small">Revisado {timeAgo(r.reviewed_at)}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
