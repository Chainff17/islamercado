import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, BarChart3, Copy, TrendingDown, TrendingUp } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatPrice } from '../lib/format'

export interface PriceSuggestion {
  n: number
  low?: number
  median?: number
  high?: number
  currency?: string
  own_duplicates?: { id: string; title: string; status: string }[]
}

/** Precio habitual de anuncios parecidos (misma categoría, título parecido), calculado en la base de datos. */
export function usePriceSuggestion(opts: {
  category?: number | null
  title?: string
  currency?: string
  period?: string | null
  exclude?: string | null
  delay?: number
}): PriceSuggestion | null {
  const { category, title = '', currency = 'USD', period = null, exclude = null, delay = 600 } = opts
  const [data, setData] = useState<PriceSuggestion | null>(null)
  const q = title.trim()
  useEffect(() => {
    if (!category || q.length < 4) {
      setData(null)
      return
    }
    let alive = true
    const t = window.setTimeout(() => {
      supabase
        .rpc('price_suggestion', { p_category: category, p_title: q, p_currency: currency, p_period: period || null, p_exclude: exclude })
        .then(({ data: d, error }) => {
          if (alive && !error) setData((d as PriceSuggestion) ?? null)
        })
    }, delay)
    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [category, q, currency, period, exclude, delay])
  return data
}

/** Ayuda de precio en el formulario de publicar + aviso de anuncio duplicado. */
export function PriceHint({ s, price, editing, onUse }: { s: PriceSuggestion | null; price: number; editing?: boolean; onUse: (v: number) => void }) {
  if (!s) return null
  const dups = editing ? [] : s.own_duplicates ?? []
  const has = s.n >= 3 && s.low != null && s.high != null && s.median != null
  if (!has && dups.length === 0) return null
  const cur = s.currency ?? 'USD'
  const tooLow = has && price > 0 && price < s.low! * 0.5
  const tooHigh = has && price > 0 && price > s.high! * 1.6

  return (
    <div className="price-hint" role="status">
      {has && (
        <div className="price-hint-main">
          <BarChart3 size={18} />
          <div>
            <strong>
              Anuncios parecidos: {formatPrice(s.low!, cur)} – {formatPrice(s.high!, cur)}
            </strong>
            <span className="muted small">
              Precio habitual {formatPrice(s.median!, cur)} · según {s.n} anuncios en IslaMercado
            </span>
          </div>
          {price !== s.median && (
            <button type="button" className="btn btn-light btn-sm" onClick={() => onUse(s.median!)}>
              Usar {formatPrice(s.median!, cur)}
            </button>
          )}
        </div>
      )}
      {tooLow && (
        <p className="price-hint-warn">
          <TrendingDown size={15} /> Tu precio está muy por debajo de lo normal. Si es un error de tecleo, corrígelo: los precios
          demasiado bajos parecen sospechosos y el anuncio puede ir a revisión.
        </p>
      )}
      {tooHigh && (
        <p className="price-hint-warn is-soft">
          <TrendingUp size={15} /> Tu precio está bastante por encima de lo habitual. Si tiene algo especial, cuéntalo en la descripción.
        </p>
      )}
      {dups.length > 0 && (
        <p className="price-hint-warn is-dup">
          <Copy size={15} />
          <span>
            Ya tienes un anuncio parecido: <Link to={`/editar/${dups[0].id}`}>«{dups[0].title}»</Link>. Es mejor editarlo o renovarlo
            que publicar otro igual (los duplicados se ven peor y pueden ir a revisión).
          </span>
        </p>
      )}
    </div>
  )
}

/** Contexto de precio en la página del anuncio: «Buen precio», «Precio normal»… y aviso si es sospechosamente bajo. */
export function PriceContext({ s, price }: { s: PriceSuggestion | null; price: number }) {
  if (!s || s.n < 3 || s.low == null || s.high == null || s.median == null || !(price > 0)) return null
  const cur = s.currency ?? 'USD'
  const range = `${formatPrice(s.low, cur)} – ${formatPrice(s.high, cur)}`
  const suspicious = s.n >= 4 && price < s.median * 0.4
  if (suspicious)
    return (
      <div className="price-ctx is-danger" role="note">
        <AlertTriangle size={16} />
        <span>
          <strong>Precio muy por debajo de lo habitual</strong> ({range} en {s.n} anuncios parecidos). Puede ser una ganga o una
          estafa: <strong>nunca pagues por adelantado</strong> y revisa el producto en persona.
        </span>
      </div>
    )
  const label = price <= s.low ? 'Buen precio' : price <= s.high * 1.1 ? 'Precio normal' : 'Por encima de lo habitual'
  const cls = price <= s.low ? 'is-good' : price <= s.high * 1.1 ? 'is-ok' : 'is-high'
  return (
    <div className={`price-ctx ${cls}`} title={`Comparado con ${s.n} anuncios parecidos en IslaMercado`}>
      <BarChart3 size={15} />
      <span>
        <strong>{label}</strong> · lo habitual: {range}
      </span>
    </div>
  )
}
