import { supabase } from './supabase'
import type { Category, SearchAlert } from './types'

/** Texto corto que describe una alerta: «bicicleta · Electrónica · La Habana» */
export function alertLabel(a: Pick<SearchAlert, 'q' | 'category_id' | 'province'>, categories: Category[]): string {
  const parts: string[] = []
  if (a.q) parts.push(`«${a.q}»`)
  if (a.category_id) parts.push(categories.find((c) => c.id === a.category_id)?.name ?? 'Categoría')
  parts.push(a.province || 'Toda Cuba')
  return parts.join(' · ')
}

/** Enlace a la búsqueda que corresponde a la alerta */
export function alertUrl(a: Pick<SearchAlert, 'q' | 'category_id' | 'province'>, categories: Category[]): string {
  const slug = a.category_id ? categories.find((c) => c.id === a.category_id)?.slug : undefined
  const qs = new URLSearchParams()
  if (a.q) qs.set('q', a.q)
  qs.set('provincia', a.province ?? '')
  return `${slug ? `/categoria/${slug}` : '/buscar'}?${qs.toString()}`
}

export async function loadAlerts(): Promise<SearchAlert[]> {
  const { data, error } = await supabase.rpc('my_search_alerts')
  if (error) throw error
  return ((data ?? []) as SearchAlert[]).map((a) => ({ ...a, new_count: Number(a.new_count) || 0 }))
}

/** Avisa al encabezado para que recalcule los contadores */
export function refreshCounts() {
  window.dispatchEvent(new Event('im:refresh-counts'))
}
