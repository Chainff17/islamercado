import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Listing, Message } from '../lib/types'
import { formatPrice, timeAgo } from '../lib/format'
import { storageUrl } from '../lib/images'
import { LoadingBlock, EmptyState, Alert } from '../components/Pagination'
import { useAuth } from '../context/AuthContext'
import { compressImage } from '../lib/compress'
import { CHAT_BUCKET, OfferCard, QUICK_BUYER, QUICK_SELLER, SeenMark, useSignedImages } from '../components/ChatParts'
import { ArrowLeft, Handshake, ImagePlus, Loader2, X } from 'lucide-react'

const MSG_SELECT = `id, listing_id, sender_id, receiver_id, body, read_at, created_at, kind, image, offer_amount, offer_currency, offer_status, offer_parent,
         listings ( title, price_usd, currency, images, status, seller_id ),
         profiles ( username )`

function lastText(m?: Message): string {
  if (!m) return ''
  if (m.kind === 'image') return '📷 Foto'
  return m.body
}

interface Conversation {
  listingId: string
  listingTitle: string
  listingImage: string
  listingPrice: number
  listingCurrency: string
  sellerId: string
  otherId: string
  otherName: string
  messages: Message[]
  lastAt: string
  unread: number
}

export default function Messages() {
  const { listingId } = useParams<{ listingId: string }>()
  const [params] = useSearchParams()
  const { user } = useAuth()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [active, setActive] = useState<string | null>(null)
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [offerOpen, setOfferOpen] = useState(false)
  const [offerAmount, setOfferAmount] = useState('')
  const photoRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLDivElement>(null)

  const target = listingId ?? params.get('to')

  // Mensaje nuevo en tiempo real (lo emite LiveNotifications): recargar sin parpadeos
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const onNew = () => setTick((t) => t + 1)
    window.addEventListener('im:new-message', onNew)
    return () => window.removeEventListener('im:new-message', onNew)
  }, [])

  useEffect(() => {
    if (!user) {
      setLoading(false)
      return
    }
    let active = true
    if (!tick) setLoading(true)
    supabase
      .from('messages')
      .select(
        MSG_SELECT,
      )
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order('created_at', { ascending: false })
      .then(({ data, error: err }) => {
        if (!active) return
        if (err) {
          setLoading(false)
          return
        }
        const rows = data as unknown as Array<
          Message & { listings?: Partial<Listing>; profiles?: { username: string | null } }
        >
        const grouped = new Map<string, Conversation>()
        for (const m of rows) {
          const otherId = m.sender_id === user.id ? m.receiver_id : m.sender_id
          const key = `${m.listing_id}__${otherId}`
          if (!grouped.has(key)) {
            grouped.set(key, {
              listingId: m.listing_id,
              listingTitle: m.listings?.title ?? 'Publicación',
              listingImage: m.listings?.images?.[0] ?? '',
              listingPrice: m.listings?.price_usd ?? 0,
              listingCurrency: m.listings?.currency ?? 'USD',
              sellerId: m.listings?.seller_id ?? '',
              otherId,
              otherName: m.profiles?.username ?? 'Vendedor',
              messages: [],
              lastAt: m.created_at,
              unread: 0,
            })
          }
          const conv = grouped.get(key)!
          if (m.created_at > conv.lastAt) conv.lastAt = m.created_at
          if (m.receiver_id === user.id && !m.read_at) conv.unread += 1
          conv.messages.push(m)
        }
        const list = Array.from(grouped.values()).map((c) => ({
          ...c,
          messages: [...c.messages].sort((a, b) =>
            a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0,
          ),
        }))
        list.sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1))
        setConversations(list)
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [user, tick])

  const appliedTarget = useRef<string | null>(null)
  useEffect(() => {
    if (target && conversations.length > 0 && appliedTarget.current !== target) {
      const match = conversations.find((c) => c.listingId === target)
      if (match) {
        appliedTarget.current = target
        setActive(`${match.listingId}__${match.otherId}`)
      }
    }
  }, [target, conversations])

  const current = conversations.find((c) => c.listingId && `${c.listingId}__${c.otherId}` === active)
  const images = useSignedImages((current?.messages ?? []).filter((m) => m.kind === 'image' && m.image).map((m) => m.image!))

  useEffect(() => {
    const box = endRef.current?.parentElement
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' })
  }, [current?.messages.length])

  useEffect(() => {
    if (!active || !user || !current || current.unread === 0) return
    supabase
      .from('messages')
      .update({ read_at: new Date().toISOString() })
      .eq('listing_id', current.listingId)
      .eq('sender_id', current.otherId)
      .eq('receiver_id', user.id)
      .is('read_at', null)
      .then(() => {
        setConversations((prev) => prev.map((c) => (`${c.listingId}__${c.otherId}` === active ? { ...c, unread: 0 } : c)))
        window.dispatchEvent(new Event('im:refresh-counts'))
      })
  }, [active, user, current?.listingId, current?.otherId, current?.unread, tick])

  async function insertMessage(extra: Partial<Message> & { body: string }): Promise<boolean> {
    if (!user || !current) return false
    setError('')
    setSending(true)
    const { error: err } = await supabase.from('messages').insert({
      listing_id: current.listingId,
      sender_id: user.id,
      receiver_id: current.otherId,
      ...extra,
    })
    setSending(false)
    if (err) {
      setError(err.message)
      return false
    }
    setTick((t) => t + 1)
    return true
  }

  async function sendPhoto(file: File | undefined) {
    if (!user || !current || !file) return
    if (!file.type.startsWith('image/')) return setError('Solo se pueden enviar fotos.')
    setSending(true)
    setError('')
    try {
      const small = await compressImage(file, { maxSide: 1280, quality: 0.75 })
      if (small.size > 5 * 1024 * 1024) throw new Error('La foto pesa demasiado (máx. 5 MB).')
      const ext = small.type === 'image/webp' ? 'webp' : small.type === 'image/png' ? 'png' : small.type === 'image/gif' ? 'gif' : 'jpg'
      const path = `${user.id}/${current.listingId}-${Date.now().toString(36)}.${ext}`
      const up = await supabase.storage.from(CHAT_BUCKET).upload(path, small, { contentType: small.type, upsert: false })
      if (up.error) throw new Error(up.error.message)
      await insertMessage({ body: body.trim() || '📷 Foto', kind: 'image', image: path })
      setBody('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la foto.')
      setSending(false)
    }
    if (photoRef.current) photoRef.current.value = ''
  }

  async function sendOffer(e: FormEvent) {
    e.preventDefault()
    const v = Number(offerAmount)
    if (!current || !Number.isFinite(v) || v <= 0) return setError('Escribe un precio válido para tu oferta.')
    if (await insertMessage({ body: 'Oferta', kind: 'offer', offer_amount: Math.round(v * 100) / 100, offer_currency: current.listingCurrency })) {
      setOfferAmount('')
      setOfferOpen(false)
    }
  }

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!body.trim()) return
    if (await insertMessage({ body: body.trim() })) setBody('')
  }

  if (loading) return <LoadingBlock />

  if (!user)
    return (
      <EmptyState
        title="Inicia sesión para ver tus mensajes"
        action={
          <Link to="/entrar" className="btn btn-primary">
            Entrar
          </Link>
        }
      />
    )

  if (conversations.length === 0)
    return (
      <EmptyState
        art
        title="Nadie te ha escrito todavía"
        message="Cuando le escribas a un vendedor, aquí verás la conversación. ¡Pregunta sin pena!"
        action={
          <Link to="/buscar" className="btn btn-outline">
            Ir a explorar
          </Link>
        }
      />
    )

  return (
    <div className="messages">
      <aside className={`conv-list ${active ? 'conv-list-hidden' : ''}`}>
        <h2 className="section-title">Conversaciones</h2>
        {conversations.map((c) => (
          <button
            key={`${c.listingId}__${c.otherId}`}
            type="button"
            className={`conv-item ${active === `${c.listingId}__${c.otherId}` ? 'conv-item-active' : ''}`}
            onClick={() => setActive(`${c.listingId}__${c.otherId}`)}
          >
            <div className="conv-avatar">
              {c.otherName.slice(0, 2).toUpperCase()}
            </div>
            <div className="conv-info">
              <div className="conv-top">
                <span className="conv-name">{c.otherName}</span>
                {c.unread > 0 && <span className="conv-unread">{c.unread}</span>}
              </div>
              <div className="conv-listing">{c.listingTitle}</div>
              <div className="conv-last">{lastText(c.messages[c.messages.length - 1])}</div>
              <div className="conv-time">{timeAgo(c.lastAt)}</div>
            </div>
          </button>
        ))}
      </aside>

      <section className={`conv-thread ${active ? '' : 'conv-thread-hidden'}`}>
        {current ? (
          <>
            <div className="thread-head">
              <button type="button" className="thread-back" onClick={() => setActive('')} aria-label="Volver a las conversaciones">
                <ArrowLeft size={18} />
              </button>
              <div>
                <Link to={`/publicacion/${current.listingId}`} className="thread-listing">
                  {current.listingImage && (
                    <img className="thread-thumb" src={storageUrl(current.listingImage)} alt="" />
                  )}
                  <span>{current.listingTitle}</span>
                  <span className="thread-price">{formatPrice(current.listingPrice, current.listingCurrency)}</span>
                </Link>
                <div className="thread-with">Con {current.otherName}</div>
              </div>
            </div>
            <div className="thread-messages">
              {current.messages.map((m, i) => {
                const mine = m.sender_id === user.id
                const lastMine = mine && !current.messages.slice(i + 1).some((x) => x.sender_id === user.id)
                if (m.kind === 'system')
                  return (
                    <div key={m.id} className="msg-system">
                      {m.body}
                    </div>
                  )
                if (m.kind === 'offer')
                  return (
                    <div key={m.id} className={`msg-offer-row ${mine ? 'is-mine' : ''}`}>
                      <OfferCard m={m} mine={mine} listPrice={current.listingPrice} onDone={() => setTick((t) => t + 1)} />
                      <div className="msg-time">{timeAgo(m.created_at)}{lastMine && <SeenMark read={!!m.read_at} />}</div>
                    </div>
                  )
                return (
                  <div key={m.id} className={`msg-bubble ${mine ? 'msg-mine' : 'msg-other'} ${m.kind === 'image' ? 'msg-photo' : ''}`}>
                    {m.kind === 'image' && m.image && (
                      images[m.image] ? (
                        <a href={images[m.image]} target="_blank" rel="noreferrer" className="msg-img">
                          <img src={images[m.image]} alt="Foto enviada en el chat" onLoad={(e) => { const box = e.currentTarget.closest('.thread-messages'); if (box) box.scrollTop = box.scrollHeight }} />
                        </a>
                      ) : (
                        <div className="msg-img is-loading"><Loader2 size={18} className="spin" /></div>
                      )
                    )}
                    {!(m.kind === 'image' && m.body === '📷 Foto') && <div className="msg-body">{m.body}</div>}
                    <div className="msg-time">{timeAgo(m.created_at)}{lastMine && <SeenMark read={!!m.read_at} />}</div>
                  </div>
                )
              })}
              <div ref={endRef} />
            </div>
            {current.messages.length <= 3 && (
              <div className="quick-replies" aria-label="Respuestas rápidas">
                {(current.sellerId === user.id ? QUICK_SELLER : QUICK_BUYER).map((t) => (
                  <button key={t} type="button" className="chip" disabled={sending} onClick={() => insertMessage({ body: t })}>
                    {t}
                  </button>
                ))}
              </div>
            )}
            {offerOpen && (
              <form className="offer-compose" onSubmit={sendOffer}>
                <Handshake size={18} />
                <span>Tu oferta</span>
                <input
                  type="number"
                  min="1"
                  step="any"
                  inputMode="decimal"
                  autoFocus
                  placeholder={`Precio en ${current.listingCurrency}`}
                  value={offerAmount}
                  onChange={(e) => setOfferAmount(e.target.value)}
                />
                <span className="muted small">Publicado: {formatPrice(current.listingPrice, current.listingCurrency)}</span>
                <button type="submit" className="btn btn-primary btn-sm" disabled={sending}>Ofrecer</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOfferOpen(false)} aria-label="Cerrar"><X size={15} /></button>
              </form>
            )}
            <form className="msg-send" onSubmit={send}>
              <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => sendPhoto(e.target.files?.[0])} />
              <button type="button" className="btn btn-light msg-tool" onClick={() => photoRef.current?.click()} disabled={sending} aria-label="Enviar una foto" title="Enviar una foto">
                <ImagePlus size={18} />
              </button>
              {current.sellerId !== user.id && (
                <button type="button" className={`btn btn-light msg-tool ${offerOpen ? 'is-on' : ''}`} onClick={() => setOfferOpen((v) => !v)} aria-label="Hacer una oferta" title="Hacer una oferta">
                  <Handshake size={18} />
                </button>
              )}
              <input
                type="text"
                placeholder="Escribe un mensaje…"
                value={body}
                maxLength={2000}
                onChange={(e) => setBody(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={sending || !body.trim()}>
                {sending ? <Loader2 size={16} className="spin" /> : 'Enviar'}
              </button>
            </form>
            {error && <Alert kind="error">{error}</Alert>}
          </>
        ) : (
          <div className="conv-empty">
            <p>Selecciona una conversación para ver los mensajes.</p>
          </div>
        )}
      </section>
    </div>
  )
}
