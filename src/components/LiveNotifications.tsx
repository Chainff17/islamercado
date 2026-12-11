import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, HelpCircle, MessageCircle, Package, Receipt, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { ORDER_STATUS } from '../lib/cuba'
import { syncPushSubscription } from '../lib/push'

/**
 * Avisos en tiempo real (Supabase Realtime):
 *  - Mensaje nuevo para mí
 *  - Pedido nuevo en una de mis ventas
 *  - Cambio de estado en uno de mis pedidos
 * Muestra un aviso dentro de la web y, si la pestaña está en segundo plano y el usuario
 * dio permiso, una notificación del sistema. Las políticas RLS garantizan que cada
 * usuario solo recibe lo suyo.
 */

interface Toast {
  id: number
  icon: 'message' | 'sale' | 'order' | 'question'
  title: string
  body: string
  to: string
}

const ICONS = { message: MessageCircle, sale: Receipt, order: Package, question: HelpCircle }
const NOTIF_PREF = 'im_notif_asked'

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

/** Pide permiso para notificaciones del sistema (debe llamarse desde un clic). */
export async function enableDeviceNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported'
  localStorage.setItem(NOTIF_PREF, '1')
  const perm = await Notification.requestPermission()
  window.dispatchEvent(new Event('im:notif-permission'))
  return perm
}

async function systemNotify(title: string, body: string, to: string) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return
  const url = `${import.meta.env.BASE_URL}${to.replace(/^\//, '')}`
  const opts: NotificationOptions = {
    body,
    tag: to,
    icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
    badge: `${import.meta.env.BASE_URL}icons/icon-192.png`,
    data: { url },
  }
  try {
    // En Android solo funcionan las notificaciones a través del service worker
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
    if (reg) return void (await reg.showNotification(title, opts))
    const n = new Notification(title, opts)
    n.onclick = () => {
      window.focus()
      location.href = url
      n.close()
    }
  } catch {
    /* sin notificaciones del sistema: queda el aviso dentro de la web */
  }
}

export default function LiveNotifications() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [toasts, setToasts] = useState<Toast[]>([])
  const pathRef = useRef(pathname)
  pathRef.current = pathname
  const seq = useRef(0)

  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = ++seq.current
    setToasts((prev) => [...prev.slice(-2), { ...t, id }])
    window.setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 8000)
    if (document.visibilityState === 'hidden') systemNotify(t.title, t.body, t.to)
  }, [])

  useEffect(() => {
    if (!user) return
    const uid = user.id
    const refresh = () => window.dispatchEvent(new Event('im:refresh-counts'))

    const channel = supabase
      .channel(`live-${uid}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${uid}` },
        (payload) => {
          const m = payload.new as { listing_id: string; body: string }
          refresh()
          window.dispatchEvent(new Event('im:new-message'))
          // Si ya está mirando esa conversación, no hace falta avisar
          if (pathRef.current.startsWith('/mensajes') && document.visibilityState === 'visible') return
          push({
            icon: 'message',
            title: 'Mensaje nuevo',
            body: m.body.length > 90 ? `${m.body.slice(0, 90)}…` : m.body,
            to: `/mensajes/${m.listing_id}`,
          })
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders', filter: `seller_id=eq.${uid}` },
        (payload) => {
          const o = payload.new as { total: number; currency: string }
          refresh()
          push({
            icon: 'sale',
            title: '¡Tienes un pedido nuevo!',
            body: `Un comprador hizo un pedido de ${o.total} ${o.currency}. Confírmalo cuanto antes.`,
            to: '/mis-ventas',
          })
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: `buyer_id=eq.${uid}` },
        (payload) => {
          const o = payload.new as { status: string }
          const old = payload.old as { status?: string }
          if (old?.status && old.status === o.status) return
          refresh()
          push({
            icon: 'order',
            title: 'Tu pedido cambió',
            body: `Estado: ${ORDER_STATUS[o.status]?.label ?? o.status}`,
            to: '/mis-compras',
          })
        },
      )
      .subscribe()

    // Preguntas nuevas en mis anuncios (Realtime admite filtros "in" de hasta 100 valores)
    let qChannel: ReturnType<typeof supabase.channel> | null = null
    let cancelled = false
    supabase
      .from('listings')
      .select('id, title')
      .eq('seller_id', uid)
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (cancelled || !data?.length) return
        const titles = new Map(data.map((l) => [l.id as string, l.title as string]))
        qChannel = supabase
          .channel(`live-q-${uid}`)
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'questions', filter: `listing_id=in.(${[...titles.keys()].join(',')})` },
            (payload) => {
              const q = payload.new as { listing_id: string; asker_id?: string; question?: string }
              if (q.asker_id === uid) return
              refresh()
              push({
                icon: 'question',
                title: 'Te hicieron una pregunta',
                body: `${titles.get(q.listing_id) ?? 'Tu anuncio'}: ${(q.question ?? '').slice(0, 80)}`,
                to: `/publicacion/${q.listing_id}`,
              })
            },
          )
          .subscribe()
      })

    return () => {
      cancelled = true
      supabase.removeChannel(channel)
      if (qChannel) supabase.removeChannel(qChannel)
    }
  }, [user, push])

  // Push: con permiso concedido, este dispositivo queda suscrito a la cuenta (avisos con la web cerrada)
  useEffect(() => {
    if (!user) return
    syncPushSubscription()
    const onPerm = () => syncPushSubscription()
    window.addEventListener('im:notif-permission', onPerm)
    return () => window.removeEventListener('im:notif-permission', onPerm)
  }, [user])

  // Al tocar una notificación del sistema (vía service worker) se navega dentro de la app
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'im:navigate' && typeof e.data.to === 'string') navigate(e.data.to)
      if (e.data?.type === 'im:refresh') window.dispatchEvent(new Event('im:refresh-counts'))
    }
    navigator.serviceWorker.addEventListener('message', onMsg)
    return () => navigator.serviceWorker.removeEventListener('message', onMsg)
  }, [navigate])

  if (!toasts.length) return null
  return (
    <div className="live-toasts" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = ICONS[t.icon]
        return (
          <div key={t.id} className="live-toast">
            <button
              type="button"
              className="live-toast-main"
              onClick={() => {
                setToasts((prev) => prev.filter((x) => x.id !== t.id))
                navigate(t.to)
              }}
            >
              <span className="live-toast-icon">
                <Icon size={18} />
              </span>
              <span className="live-toast-text">
                <strong>{t.title}</strong>
                <span>{t.body}</span>
              </span>
            </button>
            <button
              type="button"
              className="live-toast-close"
              aria-label="Cerrar aviso"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

/** Botón para activar las notificaciones del sistema en este dispositivo. */
export function DeviceNotificationsToggle({ compact = false }: { compact?: boolean }) {
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(
    notificationsSupported() ? Notification.permission : 'unsupported',
  )
  useEffect(() => {
    const sync = () => notificationsSupported() && setPerm(Notification.permission)
    window.addEventListener('im:notif-permission', sync)
    return () => window.removeEventListener('im:notif-permission', sync)
  }, [])

  if (perm === 'unsupported') {
    const ios = /iphone|ipad/i.test(navigator.userAgent)
    return compact ? null : (
      <p className="muted small">
        {ios
          ? 'En iPhone, las notificaciones funcionan cuando instalas IslaMercado en la pantalla de inicio (Compartir → «Añadir a pantalla de inicio»).'
          : 'Este navegador no admite notificaciones.'}
      </p>
    )
  }
  if (perm === 'granted')
    return compact ? null : <p className="muted small">✓ Notificaciones activadas en este dispositivo: te avisamos aunque tengas IslaMercado cerrado.</p>
  if (perm === 'denied')
    return compact ? null : (
      <p className="muted small">
        Bloqueaste las notificaciones. Para activarlas, permite las notificaciones de este sitio en los ajustes del navegador.
      </p>
    )
  return (
    <button
      type="button"
      className={compact ? 'notif-enable' : 'btn btn-outline btn-sm'}
      onClick={async () => setPerm(await enableDeviceNotifications())}
    >
      <Bell size={15} /> Avisarme en este dispositivo
    </button>
  )
}
