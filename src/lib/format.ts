import { asCurrency, convert, formatMoney, type Currency } from './cuba'

export function formatPrice(value: number, currency: string = 'USD', period?: string | null): string {
  const base = formatMoney(Number(value), asCurrency(currency))
  return period ? `${base} / ${period}` : base
}

export function formatPriceConverted(value: number, from: string, to: Currency): string {
  const f = (['USD', 'CUP', 'MLC'].includes(from) ? from : 'USD') as Currency
  return formatMoney(convert(Number(value), f, to), to)
}

export function formatDate(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString('es-CU', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  const now = Date.now()
  const sec = Math.max(0, Math.floor((now - then) / 1000))

  if (sec < 60) return 'hace un momento'
  const min = Math.floor(sec / 60)
  if (min < 60) return `hace ${min} min`
  const hrs = Math.floor(min / 60)
  if (hrs < 24) return `hace ${hrs} h`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `hace ${days} d`
  const months = Math.floor(days / 30)
  if (months < 12) return `hace ${months} mes${months > 1 ? 'es' : ''}`
  return `hace ${Math.floor(months / 12)} año(s)`
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function ratingText(rating: number | null | undefined): string {
  if (rating === null || rating === undefined) return 'Sin reseñas'
  return `${rating.toFixed(1)} ⭐`
}

export function discountPct(price: number, original: number | null | undefined): number | null {
  if (!original || original <= price) return null
  return Math.round(((original - price) / original) * 100)
}

export function conditionLabel(c: string): string {
  const map: Record<string, string> = {
    nuevo: 'Nuevo',
    como_nuevo: 'Como nuevo',
    'like-new': 'Como nuevo',
    usado: 'Usado',
    mal: 'En mal estado',
  }
  return map[c] ?? c
}

/** Número de usuario de 12 dígitos en grupos de 4: 4249 4196 0223 */
export function formatUserNumber(n: string | null | undefined): string {
  const d = (n ?? '').replace(/\D/g, '')
  return d.replace(/(\d{4})(?=\d)/g, '$1 ')
}
