import { supabase } from './supabase'

/**
 * Notificaciones push (llegan aunque IslaMercado esté cerrado).
 * El navegador se suscribe con nuestra clave pública VAPID y guardamos la suscripción en la base de
 * datos (save_push_subscription). La base de datos y la función «notify» deciden y envían los avisos.
 */
export const VAPID_PUBLIC_KEY = 'BI5RFtGQhO628Y-TZfif6yTbUQeB3zbqhPvOLy1tXLn18HwquQAuRRlzKz5miwX242f3tCbldQuDfKvpj29CdmM'

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function keyBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4))
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function sameKey(sub: PushSubscription): boolean {
  const k = sub.options?.applicationServerKey
  if (!k) return true
  const a = new Uint8Array(k)
  const b = keyBytes(VAPID_PUBLIC_KEY)
  return a.length === b.length && a.every((v, i) => v === b[i])
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  if (reg) return reg
  // En desarrollo no hay service worker; en producción se registra en main.tsx
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))])
}

/** Suscribe este dispositivo (si el usuario ya dio permiso) y lo guarda para la cuenta actual */
export async function syncPushSubscription(): Promise<boolean> {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return false
    const reg = await registration()
    if (!reg) return false
    let sub = await reg.pushManager.getSubscription()
    if (sub && !sameKey(sub)) {
      await sub.unsubscribe()
      sub = null
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) })
    const json = sub.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false
    const { error } = await supabase.rpc('save_push_subscription', {
      p_endpoint: json.endpoint,
      p_p256dh: json.keys.p256dh,
      p_auth: json.keys.auth,
      p_user_agent: navigator.userAgent.slice(0, 300),
    })
    return !error
  } catch {
    return false
  }
}

/** Al cerrar sesión: este dispositivo deja de recibir avisos de la cuenta */
export async function removePushSubscription(): Promise<void> {
  try {
    if (!pushSupported()) return
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (!sub) return
    await supabase.rpc('delete_push_subscription', { p_endpoint: sub.endpoint })
    await sub.unsubscribe()
  } catch {
    /* sin conexión: la suscripción caducará sola */
  }
}
