import { useEffect, useState } from 'react'
import { BarChart3, Check, Copy, Link2, Search, Send } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { copyText, siteBase } from '../lib/share'
import { LoadingBlock } from '../components/Pagination'

interface Day {
  day: string
  visitors: number
  pageviews: number
  signups: number
  listings: number
  orders: number
}
interface Stats {
  days: Day[]
  sources: { source: string; visitors: number }[]
  pages: { path: string; views: number }[]
  totals: { users: number; listings_active: number; sellers_active: number; orders_open: number; alerts: number; referrals: number }
}

const RANGES = [7, 30, 90]
const SOURCE_LABEL: Record<string, string> = {
  directo: 'Directo / sin origen',
  video: 'Vídeo promocional',
  qr: 'Código QR',
  compartir: 'Anuncios compartidos',
  invitacion: 'Invitaciones de vendedores',
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  facebook: 'Facebook',
}
const PAGE_LABEL: Record<string, string> = {
  '/': 'Portada',
  '/buscar': 'Buscar',
  '/publicacion/:id': 'Ficha de anuncio',
  '/registro': 'Crear cuenta',
  '/entrar': 'Entrar',
  '/planes': 'Planes',
  '/publicar': 'Publicar',
  '/mapa': 'Mapa',
  '/ayuda': 'Ayuda',
}

/** Pestaña «Estadísticas» del panel: visitas propias y anónimas + actividad del mercado */
export function StatsTab({ onError }: { onError: (m: string) => void }) {
  const [days, setDays] = useState(30)
  const [stats, setStats] = useState<Stats | null>(null)
  const [freeSellers, setFreeSellers] = useState<number | null>(null)
  useEffect(() => {
    supabase.rpc('admin_free_sellers').then(({ data }) => setFreeSellers(typeof data === 'number' ? data : null))
  }, [])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    supabase.rpc('admin_stats', { p_days: days }).then(({ data, error }) => {
      if (!active) return
      if (error) onError(error.message)
      else setStats(data as Stats)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [days, onError])

  if (loading || !stats) return <LoadingBlock />
  const list = stats.days ?? []
  const sum = (k: keyof Day) => list.reduce((n, d) => n + Number(d[k] || 0), 0)
  const maxV = Math.max(1, ...list.map((d) => d.visitors))
  const t = stats.totals

  return (
    <div className="stats-tab">
      <div className="stats-tools">
        <h3 className="card-h"><BarChart3 size={18} /> Estadísticas</h3>
        <div className="seg">
          {RANGES.map((r) => (
            <button key={r} type="button" className={days === r ? 'is-on' : ''} onClick={() => setDays(r)}>{r} días</button>
          ))}
        </div>
      </div>

      <div className="stats-row">
        <div className="stat"><strong>{sum('visitors')}</strong><span>Visitas (personas por día)</span></div>
        <div className="stat"><strong>{sum('pageviews')}</strong><span>Páginas vistas</span></div>
        <div className="stat"><strong>{sum('signups')}</strong><span>Cuentas nuevas</span></div>
        <div className="stat"><strong>{sum('listings')}</strong><span>Anuncios nuevos</span></div>
        <div className="stat"><strong>{sum('orders')}</strong><span>Pedidos</span></div>
      </div>

      <div className="card stats-chart" aria-label="Visitas por día">
        <div className="chart-bars">
          {list.map((d) => (
            <div key={d.day} className="chart-col" title={`${d.day}: ${d.visitors} visitas · ${d.pageviews} páginas · ${d.signups} cuentas · ${d.listings} anuncios · ${d.orders} pedidos`}>
              <div className="chart-bar" style={{ height: `${(d.visitors / maxV) * 100}%` }}>
                {d.signups > 0 && <span className="chart-dot" />}
              </div>
            </div>
          ))}
        </div>
        <div className="chart-axis muted small">
          <span>{list[0]?.day.slice(5).split('-').reverse().join('/')}</span>
          <span>Visitas por día (punto = hubo registros) · máx. {maxV}</span>
          <span>hoy</span>
        </div>
      </div>

      <div className="stats-grid">
        <div className="card">
          <h4 className="card-h">¿De dónde llegan?</h4>
          {stats.sources.length === 0 ? <p className="muted small">Aún no hay datos.</p> : (
            <table className="stats-table">
              <tbody>
                {stats.sources.map((s) => (
                  <tr key={s.source}><td>{SOURCE_LABEL[s.source] ?? s.source}</td><td>{s.visitors}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card">
          <h4 className="card-h">Páginas más vistas</h4>
          {stats.pages.length === 0 ? <p className="muted small">Aún no hay datos.</p> : (
            <table className="stats-table">
              <tbody>
                {stats.pages.map((p) => (
                  <tr key={p.path}><td>{PAGE_LABEL[p.path] ?? p.path}</td><td>{p.views}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card">
          <h4 className="card-h">Ahora mismo</h4>
          <table className="stats-table">
            <tbody>
              <tr><td>Usuarios registrados</td><td>{t.users}</td></tr>
              <tr><td>Vendedores con plan de pago</td><td>{t.sellers_active}</td></tr>
              {freeSellers !== null && <tr><td>Vendedores con plan gratis</td><td>{freeSellers}</td></tr>}
              <tr><td>Anuncios públicos</td><td>{t.listings_active}</td></tr>
              <tr><td>Pedidos abiertos</td><td>{t.orders_open}</td></tr>
              <tr><td>Alertas de búsqueda</td><td>{t.alerts}</td></tr>
              <tr><td>Cuentas invitadas</td><td>{t.referrals}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h4 className="card-h"><Link2 size={16} /> Enlaces para medir tu publicidad</h4>
        <p className="muted small">Usa un enlace distinto en cada sitio donde anuncies la web y aquí verás cuántas personas llegan por cada uno.</p>
        {[
          ['video', 'Vídeo promocional'],
          ['qr', 'Código QR / carteles'],
          ['facebook', 'Facebook'],
          ['whatsapp', 'Grupos de WhatsApp'],
          ['telegram', 'Telegram'],
        ].map(([ref, label]) => (
          <RefLink key={ref} label={label} url={`${siteBase()}?ref=${ref}`} />
        ))}
      </div>
      <SearchStatsCard days={days} />
      <TelegramCard />
      <p className="muted small">Las visitas se cuentan de forma anónima (sin cookies de terceros); una misma persona cuenta una vez por día.</p>
    </div>
  )
}

function RefLink({ label, url }: { label: string; url: string }) {
  const [ok, setOk] = useState(false)
  return (
    <div className="ref-link">
      <span>{label}</span>
      <code>{url}</code>
      <button
        type="button"
        className="btn btn-light btn-sm"
        onClick={async () => {
          if (await copyText(url)) {
            setOk(true)
            window.setTimeout(() => setOk(false), 2000)
          }
        }}
      >
        {ok ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  )
}

/** Canal de Telegram: los anuncios nuevos se publican solos cuando el bot está configurado */
function TelegramCard() {
  const [state, setState] = useState<{ busy: boolean; msg: string; ok?: boolean }>({ busy: false, msg: '' })

  async function test() {
    setState({ busy: true, msg: 'Probando…' })
    const { data: id, error } = await supabase.rpc('admin_telegram_test')
    if (error) return setState({ busy: false, msg: error.message, ok: false })
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 1500))
      const { data } = await supabase.rpc('admin_telegram_result', { p_id: id })
      const res = data as { status: number | null; error: string | null; result: { ok?: boolean; bot?: string; error?: string } | null } | null
      if (res) {
        const r = res.result
        if (r?.ok) return setState({ busy: false, ok: true, msg: `Conectado con @${r.bot}. Se envió un mensaje de prueba al canal.` })
        return setState({ busy: false, ok: false, msg: r?.error || res.error || `Error ${res.status}` })
      }
    }
    setState({ busy: false, ok: false, msg: 'Sin respuesta. Inténtalo de nuevo en un minuto.' })
  }

  return (
    <div className="card">
      <h4 className="card-h"><Send size={16} /> Canal de Telegram</h4>
      <p className="muted small">
        Cada anuncio nuevo aprobado se publica solo en tu canal de Telegram (foto, precio, provincia y enlace). Para activarlo, el
        bot del canal debe estar configurado en Supabase (TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID).
      </p>
      <button type="button" className="btn btn-light btn-sm" onClick={test} disabled={state.busy}>
        <Send size={14} /> Probar conexión
      </button>
      {state.msg && <p className={`small ${state.ok === false ? 'text-danger' : state.ok ? 'text-success' : 'muted'}`}>{state.msg}</p>}
    </div>
  )
}

/** Lo que la gente busca (y lo que busca y no encuentra: ideas de qué anuncios faltan) */
interface SearchStats {
  top: { q: string; n: number; results: number }[]
  empty: { q: string; n: number }[]
  total: number
}
function SearchStatsCard({ days }: { days: number }) {
  const [data, setData] = useState<SearchStats | null>(null)
  useEffect(() => {
    supabase.rpc('admin_search_stats', { p_days: days }).then(({ data: d }) => setData((d as SearchStats | null) ?? null))
  }, [days])
  if (!data) return null
  return (
    <div className="card">
      <h4 className="card-h"><Search size={16} /> Búsquedas ({data.total})</h4>
      {data.total === 0 ? (
        <p className="muted small">Todavía no hay búsquedas registradas en este periodo.</p>
      ) : (
        <div className="search-stats">
          <div>
            <strong className="small">Lo más buscado</strong>
            <ol>
              {data.top.map((r) => (
                <li key={r.q}>
                  <span>{r.q}</span> <span className="muted">{r.n}×{r.results === 0 ? ' · sin resultados' : ''}</span>
                </li>
              ))}
            </ol>
          </div>
          <div>
            <strong className="small">Buscan y no encuentran</strong>
            {data.empty.length === 0 ? (
              <p className="muted small">Nada por ahora.</p>
            ) : (
              <ol>
                {data.empty.map((r) => (
                  <li key={r.q}>
                    <span>{r.q}</span> <span className="muted">{r.n}×</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="muted small">Pista: consigue vendedores de esto, o añade un sinónimo si ya existe con otro nombre.</p>
          </div>
        </div>
      )}
    </div>
  )
}
