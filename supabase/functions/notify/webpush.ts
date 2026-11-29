// Web Push sin dependencias (solo WebCrypto + fetch): funciona en Deno (Supabase Edge) y en Node 20+.
//  - Cifrado del mensaje: RFC 8291 (aes128gcm)
//  - Autenticación del servidor: VAPID, RFC 8292 (JWT ES256)

export interface PushSub {
  endpoint: string
  p256dh: string
  auth: string
}

export interface VapidKeys {
  /** Clave pública sin comprimir (65 bytes) en base64url: la misma que usa el navegador */
  publicKey: string
  /** Escalar privado «d» (32 bytes) en base64url */
  privateKey: string
  /** mailto: o https: de contacto para los servicios de push */
  subject: string
}

const te = new TextEncoder()

export function b64uDecode(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function b64uEncode(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8)
  return new Uint8Array(bits)
}

const vapidKeyCache = new Map<string, CryptoKey>()

async function vapidSigningKey(v: VapidKeys): Promise<CryptoKey> {
  const cached = vapidKeyCache.get(v.privateKey)
  if (cached) return cached
  const pub = b64uDecode(v.publicKey)
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('VAPID public key inválida')
  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    x: b64uEncode(pub.slice(1, 33)),
    y: b64uEncode(pub.slice(33, 65)),
    d: v.privateKey,
    ext: true,
  }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  vapidKeyCache.set(v.privateKey, key)
  return key
}

/** Cabecera Authorization «vapid t=<JWT>, k=<clave pública>» */
export async function vapidAuthorization(endpoint: string, v: VapidKeys, ttlSeconds = 12 * 3600): Promise<string> {
  const aud = new URL(endpoint).origin
  const header = b64uEncode(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const payload = b64uEncode(te.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + ttlSeconds, sub: v.subject })))
  const unsigned = `${header}.${payload}`
  // WebCrypto devuelve la firma ECDSA en formato r||s (64 bytes), justo el que exige JWT
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await vapidSigningKey(v), te.encode(unsigned))
  return `vapid t=${unsigned}.${b64uEncode(sig)}, k=${v.publicKey}`
}

/** Cifra el contenido para una suscripción (un único registro aes128gcm) */
export async function encryptPayload(sub: PushSub, plaintext: Uint8Array): Promise<Uint8Array> {
  const uaPublic = b64uDecode(sub.p256dh)
  const authSecret = b64uDecode(sub.auth)
  if (uaPublic.length !== 65) throw new Error('p256dh inválida')
  if (authSecret.length < 16) throw new Error('auth inválida')

  const local = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256))

  const ikm = await hkdf(authSecret, ecdhSecret, concat(te.encode('WebPush: info\0'), uaPublic, asPublic), 32)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12)

  const rs = 4096
  if (plaintext.length + 17 > rs) throw new Error('Mensaje demasiado largo')
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const padded = concat(plaintext, new Uint8Array([2])) // 0x02 = último registro
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, padded))

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, rs, false)
  header[20] = asPublic.length
  header.set(asPublic, 21)
  return concat(header, ciphertext)
}

export interface SendOptions {
  ttl?: number
  urgency?: 'very-low' | 'low' | 'normal' | 'high'
}

/** Envía una notificación. Devuelve el código HTTP del servicio de push (201 = entregado; 404/410 = suscripción caducada) */
export async function sendWebPush(sub: PushSub, data: string, vapid: VapidKeys, opts: SendOptions = {}): Promise<number> {
  const body = await encryptPayload(sub, te.encode(data))
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(sub.endpoint, vapid),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(opts.ttl ?? 86400),
      Urgency: opts.urgency ?? 'normal',
    },
    body,
  })
  await res.body?.cancel()
  return res.status
}
