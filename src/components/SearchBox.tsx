import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Clock, CornerDownLeft, LayoutGrid, Search, TrendingUp, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { storageUrl } from '../lib/images'
import { formatPrice } from '../lib/format'

const RECENT_KEY = 'im_recent_searches'

interface Suggest {
  queries?: string[]
  categories?: { slug: string; name: string }[]
  listings?: { id: string; title: string; image: string | null; price: number; currency: string }[]
  didyoumean?: string | null
  popular?: string[]
}

type Option =
  | { kind: 'search' | 'recent' | 'popular' | 'query' | 'fix'; label: string; to: string; q: string }
  | { kind: 'cat'; label: string; to: string }
  | { kind: 'listing'; label: string; to: string; image: string | null; price: string }

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 6) : []
  } catch {
    return []
  }
}
function saveRecent(term: string) {
  try {
    const list = [term, ...readRecent().filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, 6)
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    /* modo privado */
  }
}
const searchTo = (q: string) => `/buscar?q=${encodeURIComponent(q)}`

/** Buscador de la cabecera con sugerencias mientras se escribe. */
export default function SearchBox() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const urlQ = params.get('q') ?? ''
  const [q, setQ] = useState(urlQ)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [data, setData] = useState<Suggest>({})
  const [popular, setPopular] = useState<string[] | null>(null)
  const [recent, setRecent] = useState<string[]>(readRecent)
  const inputRef = useRef<HTMLInputElement>(null)
  const blurTimer = useRef<number>()

  useEffect(() => setQ(urlQ), [urlQ])
  useEffect(() => setOpen(false), [pathname, urlQ])

  // Búsquedas populares (una vez, al abrir el buscador vacío)
  useEffect(() => {
    if (!open || popular !== null) return
    setPopular([])
    supabase.rpc('search_suggest', { p_q: '' }).then(({ data: d }) => setPopular(((d as Suggest | null)?.popular ?? []).slice(0, 6)))
  }, [open, popular])

  // Sugerencias mientras se escribe (con una pequeña espera para no gastar datos)
  useEffect(() => {
    const term = q.trim()
    if (!open || term.length < 2) {
      setData({})
      return
    }
    let alive = true
    const t = window.setTimeout(() => {
      supabase.rpc('search_suggest', { p_q: term }).then(({ data: d }) => {
        if (alive) setData((d as Suggest) ?? {})
      })
    }, 220)
    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [q, open])

  const term = q.trim()
  const options: Option[] = []
  if (term.length >= 2) {
    options.push({ kind: 'search', label: term, to: searchTo(term), q: term })
    if (data.didyoumean && !data.listings?.length) options.push({ kind: 'fix', label: data.didyoumean, to: searchTo(data.didyoumean), q: data.didyoumean })
    for (const s of data.queries ?? []) options.push({ kind: 'query', label: s, to: searchTo(s), q: s })
    for (const c of data.categories ?? []) options.push({ kind: 'cat', label: c.name, to: `/categoria/${c.slug}` })
    for (const l of data.listings ?? [])
      options.push({ kind: 'listing', label: l.title, to: `/publicacion/${l.id}`, image: l.image, price: formatPrice(Number(l.price), l.currency) })
  } else {
    for (const s of recent) options.push({ kind: 'recent', label: s, to: searchTo(s), q: s })
    for (const s of popular ?? []) if (!recent.includes(s)) options.push({ kind: 'popular', label: s, to: searchTo(s), q: s })
  }

  function go(o: Option) {
    if ('q' in o) saveRecent(o.q)
    setRecent(readRecent())
    setOpen(false)
    inputRef.current?.blur()
    navigate(o.to)
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (active >= 0 && options[active]) return go(options[active])
    if (term) saveRecent(term)
    setRecent(readRecent())
    setOpen(false)
    inputRef.current?.blur()
    navigate(term ? searchTo(term) : '/buscar')
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(options.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(-1, i - 1))
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    }
  }

  function clearRecent() {
    try {
      localStorage.removeItem(RECENT_KEY)
    } catch {
      /* modo privado */
    }
    setRecent([])
  }

  const show = open && options.length > 0
  return (
    <form
      className={`hdr-search ${show ? 'has-suggest' : ''}`}
      onSubmit={onSubmit}
      role="search"
      data-tour="search"
      onFocus={() => {
        window.clearTimeout(blurTimer.current)
        setOpen(true)
      }}
      onBlur={() => {
        blurTimer.current = window.setTimeout(() => setOpen(false), 150)
      }}
    >
      <Search size={18} className="hdr-search-icon" />
      <input
        ref={inputRef}
        type="search"
        placeholder="Busca productos, motorina, celular, casa…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setActive(-1)
          setOpen(true)
        }}
        onKeyDown={onKey}
        aria-label="Buscar anuncios"
        aria-autocomplete="list"
        aria-expanded={show}
        aria-controls="search-suggest"
        autoComplete="off"
        enterKeyHint="search"
      />
      <button type="submit" className="hdr-search-kbd" aria-label="Buscar">
        <CornerDownLeft size={13} />
      </button>

      {show && (
        <div className="suggest" id="search-suggest" role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {term.length < 2 && recent.length > 0 && (
            <div className="suggest-head">
              <span>Búsquedas recientes</span>
              <button type="button" onClick={clearRecent}>Borrar</button>
            </div>
          )}
          {options.map((o, i) => {
            const first = term.length < 2 && o.kind === 'popular' && (i === 0 || options[i - 1].kind !== 'popular')
            const firstListing = o.kind === 'listing' && options[i - 1]?.kind !== 'listing'
            return (
              <div key={o.kind + o.to}>
                {first && <div className="suggest-head"><span>Lo más buscado</span></div>}
                {firstListing && <div className="suggest-head"><span>Anuncios</span></div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  className={`suggest-item is-${o.kind} ${i === active ? 'is-active' : ''}`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(o)}
                >
                  {o.kind === 'listing' ? (
                    o.image ? <img src={storageUrl(o.image, 80)} alt="" loading="lazy" /> : <span className="suggest-noimg" />
                  ) : o.kind === 'cat' ? (
                    <LayoutGrid size={15} />
                  ) : o.kind === 'recent' ? (
                    <Clock size={15} />
                  ) : o.kind === 'popular' ? (
                    <TrendingUp size={15} />
                  ) : (
                    <Search size={15} />
                  )}
                  <span className="suggest-label">
                    {o.kind === 'search' ? <>Buscar «<strong>{o.label}</strong>»</> : o.kind === 'fix' ? <>¿Quisiste decir <strong>{o.label}</strong>?</> : o.kind === 'cat' ? <>Ver todo en <strong>{o.label}</strong></> : o.label}
                  </span>
                  {o.kind === 'listing' && <span className="suggest-price">{o.price}</span>}
                  {o.kind === 'recent' && (
                    <span
                      className="suggest-x"
                      role="button"
                      aria-label="Quitar"
                      onClick={(e) => {
                        e.stopPropagation()
                        try {
                          localStorage.setItem(RECENT_KEY, JSON.stringify(readRecent().filter((x) => x !== o.label)))
                        } catch {
                          /* modo privado */
                        }
                        setRecent(readRecent())
                      }}
                    >
                      <X size={13} />
                    </span>
                  )}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </form>
  )
}
