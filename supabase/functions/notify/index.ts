// IslaMercado · función «notify»
// La base de datos la llama (pg_net, función public.im_notify) cuando pasa algo importante:
//   - push:     notificación al teléfono/PC de uno o varios usuarios (Web Push)
//   - telegram: publica un anuncio nuevo en el canal de Telegram
// Protegida con la cabecera x-im-secret (el mismo secreto está en Vault: im_notify_secret).
//
// Secretos de la función (Supabase → Edge Functions → Secrets):
//   NOTIFY_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID   (opcionales: sin ellos no se publica en Telegram)
//
// Despliegue: el cuerpo que se sube es webpush.ts + este archivo (sin la línea de import).
import { sendWebPush, type PushSub, type VapidKeys } from './webpush.ts'

interface PushPayload {
  subs: PushSub[]
  title: string
  body: string
  url: string
  tag?: string
}
interface TelegramPayload {
  title: string
  price: string
  province: string
  url: string
  photo?: string | null
  category?: string | null
}
interface Payload {
  push?: PushPayload | null
  telegram?: TelegramPayload | null
  telegram_test?: boolean
}

const env = (k: string) => Deno.env.get(k) ?? ''

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
}

function safeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

async function doPush(p: PushPayload) {
  const vapid: VapidKeys = { publicKey: env('VAPID_PUBLIC_KEY'), privateKey: env('VAPID_PRIVATE_KEY'), subject: env('VAPID_SUBJECT') || 'mailto:islamercadocuba@gmail.com' }
  if (!vapid.publicKey || !vapid.privateKey) return { skipped: 'sin claves VAPID' }
  const data = JSON.stringify({ title: p.title.slice(0, 120), body: p.body.slice(0, 240), url: p.url, tag: p.tag ?? p.url })
  const subs = (p.subs ?? []).filter((s) => s?.endpoint?.startsWith('https://')).slice(0, 500)
  const dead: string[] = []
  let sent = 0
  // De 20 en 20 para no saturar
  for (let i = 0; i < subs.length; i += 20) {
    await Promise.all(
      subs.slice(i, i + 20).map(async (s) => {
        try {
          const status = await sendWebPush(s, data, vapid, { ttl: 2 * 86400, urgency: 'normal' })
          if (status === 404 || status === 410) dead.push(s.endpoint)
          else if (status >= 200 && status < 300) sent++
        } catch {
          /* suscripción rota: se ignora */
        }
      }),
    )
  }
  // Borra las suscripciones caducadas (el usuario desinstaló o revocó el permiso)
  const sr = env('SUPABASE_SERVICE_ROLE_KEY')
  if (dead.length && sr) {
    const list = dead.map((e) => `"${e.replace(/"/g, '')}"`).join(',')
    await fetch(`${env('SUPABASE_URL')}/rest/v1/push_subscriptions?endpoint=in.(${encodeURIComponent(list)})`, {
      method: 'DELETE',
      headers: { apikey: sr, Authorization: `Bearer ${sr}` },
    }).catch(() => {})
  }
  return { sent, dead: dead.length }
}

async function tg(method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const out = await res.json().catch(() => ({}))
  return { ok: !!out.ok, description: out.description as string | undefined, result: out.result }
}

async function doTelegram(t: TelegramPayload) {
  const chat = env('TELEGRAM_CHAT_ID')
  if (!env('TELEGRAM_BOT_TOKEN') || !chat) return { skipped: 'Telegram no configurado' }
  const caption =
    `🆕 <b>${esc(t.title)}</b>\n` +
    `💰 ${esc(t.price)}\n` +
    `📍 ${esc(t.province)}` +
    (t.category ? `\n🏷️ ${esc(t.category)}` : '') +
    `\n\n👉 <a href="${esc(t.url)}">Ver anuncio en IslaMercado</a>`
  const reply_markup = { inline_keyboard: [[{ text: 'Ver anuncio', url: t.url }]] }
  if (t.photo) {
    const r = await tg('sendPhoto', { chat_id: chat, photo: t.photo, caption, parse_mode: 'HTML', reply_markup })
    if (r.ok) return { ok: true, via: 'photo' }
  }
  const r = await tg('sendMessage', { chat_id: chat, text: caption, parse_mode: 'HTML', reply_markup, link_preview_options: { is_disabled: true } })
  return { ok: r.ok, via: 'text', error: r.ok ? undefined : r.description }
}

async function telegramTest() {
  if (!env('TELEGRAM_BOT_TOKEN')) return { ok: false, error: 'Falta TELEGRAM_BOT_TOKEN' }
  const me = await tg('getMe', {})
  if (!me.ok) return { ok: false, error: `Token inválido: ${me.description}` }
  const chat = env('TELEGRAM_CHAT_ID')
  if (!chat) return { ok: false, bot: me.result?.username, error: 'Falta TELEGRAM_CHAT_ID' }
  const msg = await tg('sendMessage', { chat_id: chat, text: '✅ IslaMercado conectado. Aquí aparecerán los anuncios nuevos.' })
  return { ok: msg.ok, bot: me.result?.username, error: msg.ok ? undefined : msg.description }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  if (!safeEqual(req.headers.get('x-im-secret') ?? '', env('NOTIFY_SECRET'))) return json({ error: 'unauthorized' }, 401)
  let p: Payload
  try {
    p = await req.json()
  } catch {
    return json({ error: 'json' }, 400)
  }
  const out: Record<string, unknown> = {}
  if (p.telegram_test) out.telegram_test = await telegramTest()
  const tasks: Promise<void>[] = []
  if (p.push) tasks.push(doPush(p.push).then((r) => void (out.push = r)).catch((e) => void (out.push = { error: String(e) })))
  if (p.telegram) tasks.push(doTelegram(p.telegram).then((r) => void (out.telegram = r)).catch((e) => void (out.telegram = { error: String(e) })))
  await Promise.all(tasks)
  return json(out)
})
