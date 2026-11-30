import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BellRing, Search, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import type { Category, SearchAlert } from '../lib/types'
import { alertLabel, alertUrl, loadAlerts, refreshCounts } from '../lib/alerts'
import { formatDate } from '../lib/format'
import { Alert, EmptyState, LoadingBlock } from '../components/Pagination'

export default function SearchAlerts() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [alerts, setAlerts] = useState<SearchAlert[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      setAlerts(await loadAlerts())
    } catch (e) {
      setError((e as Error).message)
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    load()
    supabase.from('categories').select('id, slug, name, icon').order('id').then(({ data }) => setCategories(data ?? []))
  }, [load])

  async function open(a: SearchAlert) {
    await supabase.rpc('mark_search_seen', { p_id: a.id })
    refreshCounts()
    navigate(alertUrl(a, categories))
  }

  async function remove(a: SearchAlert) {
    if (!window.confirm('¿Borrar esta alerta?')) return
    const { error: err } = await supabase.from('saved_searches').delete().eq('id', a.id)
    if (err) return setError(err.message)
    setAlerts((xs) => xs.filter((x) => x.id !== a.id))
    refreshCounts()
  }

  if (authLoading) return <LoadingBlock />
  if (!user) return <EmptyState title="Inicia sesión para ver tus alertas" action={<Link to="/entrar" className="btn btn-primary">Entrar</Link>} />

  return (
    <div className="page alerts-page">
      <div className="page-head">
        <h1>Mis alertas</h1>
        <p className="muted">Te avisamos cuando alguien publica algo que coincide con lo que buscas. Crea una con el botón <strong>«Avísame»</strong> en cualquier búsqueda.</p>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {loading ? (
        <LoadingBlock />
      ) : alerts.length === 0 ? (
        <EmptyState
          art
          title="Todavía no estás velando nada"
          message="Busca lo que necesitas (por ejemplo «bicicleta» en La Habana), pulsa «Avísame» y nosotros te lo velamos."
          action={<Link to="/buscar" className="btn btn-primary"><Search size={16} /> Buscar</Link>}
        />
      ) : (
        <div className="alert-list">
          {alerts.map((a) => (
            <div key={a.id} className={`card alert-row ${a.new_count > 0 ? 'has-new' : ''}`}>
              <span className="alert-ico"><BellRing size={18} /></span>
              <button type="button" className="alert-main" onClick={() => open(a)}>
                <strong>{alertLabel(a, categories)}</strong>
                <span className="muted small">Creada el {formatDate(a.created_at)}</span>
              </button>
              {a.new_count > 0 ? (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => open(a)}>
                  {a.new_count} nuevo{a.new_count === 1 ? '' : 's'}
                </button>
              ) : (
                <span className="muted small">Sin novedades</span>
              )}
              <button type="button" className="btn btn-ghost btn-sm text-danger" aria-label="Borrar alerta" onClick={() => remove(a)}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <p className="muted small">Puedes tener hasta 10 alertas.</p>
        </div>
      )}
    </div>
  )
}
