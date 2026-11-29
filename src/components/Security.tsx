import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { AlertTriangle, BadgeCheck, Copy, Eye, EyeOff, Fingerprint, Flag, KeyRound, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { supabase, INITIAL_URL_HASH } from '../lib/supabase'
import { authErrorEs, checkPassword } from '../lib/authSecurity'
import { useAuth } from '../context/AuthContext'
import { useSeller } from '../context/SellerContext'
import { Alert } from './Pagination'

/* ───────────────────────── Campo de contraseña con medidor ───────────────────────── */

export function PasswordInput({
  value,
  onChange,
  placeholder,
  autoComplete = 'current-password',
  required = true,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoComplete?: string
  required?: boolean
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="pw-input">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? '••••••••'}
        autoComplete={autoComplete}
        required={required}
        maxLength={72}
      />
      <button type="button" className="pw-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  )
}

export function PasswordStrength({ password, context = [] }: { password: string; context?: string[] }) {
  if (!password) return <p className="pw-hint">Mínimo 8 caracteres, con letras y números.</p>
  const c = checkPassword(password, context)
  return (
    <div className="pw-strength">
      <div className="pw-bars" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={i < Math.max(1, c.score) ? `on s${c.score}` : ''} />
        ))}
      </div>
      <span className={`pw-label s${c.score}`}>{c.label}</span>
      {c.issues.length > 0 && <span className="pw-issues">{c.issues.join(' · ')}</span>}
    </div>
  )
}

/* ───────────────────────── Enlaces de correo (HashRouter) ───────────────────────── */

/**
 * Procesa el regreso desde los correos de Supabase. El cliente ya canjeó el token del hash;
 * aquí solo llevamos al usuario a la ruta correcta y mostramos un aviso.
 */
export function AuthLinkHandler() {
  const { loading, recovery, setNotice } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const done = useRef(false)

  useEffect(() => {
    if (loading || done.current) return
    const raw = INITIAL_URL_HASH.replace(/^#\/?/, '')
    if (!/(access_token|error_description|error_code)=/.test(raw)) return
    done.current = true
    const params = new URLSearchParams(raw)
    const err = params.get('error_description') || params.get('error')
    const type = params.get('type')
    if (err) {
      const expired = /expired|invalid/i.test(err) || params.get('error_code') === 'otp_expired'
      setNotice(expired ? 'El enlace del correo venció o ya se usó. Pide uno nuevo.' : 'No se pudo validar el enlace del correo.')
      navigate(type === 'recovery' ? '/recuperar' : '/entrar', { replace: true })
    } else if (type === 'recovery') {
      navigate('/restablecer', { replace: true })
    } else if (type === 'signup' || type === 'email' || type === 'invite') {
      setNotice('¡Correo confirmado! Tu cuenta ya está activa.')
      navigate('/', { replace: true })
    } else if (type === 'email_change') {
      setNotice('Tu nuevo correo quedó confirmado.')
      navigate('/perfil', { replace: true })
    } else {
      navigate('/', { replace: true })
    }
  }, [loading, navigate, setNotice])

  // Si llega el evento PASSWORD_RECOVERY por otra vía, llevar a la página de nueva contraseña
  useEffect(() => {
    if (recovery && pathname !== '/restablecer' && pathname !== '/recuperar') navigate('/restablecer', { replace: true })
  }, [recovery, pathname, navigate])

  return null
}

/** Avisos globales: correo confirmado, cuenta suspendida, admin sin 2FA… */
export function GlobalNotices() {
  const { notice, setNotice, user } = useAuth()
  const { status } = useSeller()
  const banned = user ? status?.banned : null
  return (
    <>
      {notice && (
        <div className="global-notice">
          <ShieldCheck size={18} />
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Cerrar">
            <X size={16} />
          </button>
        </div>
      )}
      {banned && (
        <div className="global-notice notice-danger">
          <ShieldAlert size={18} />
          <span>
            <strong>Tu cuenta está suspendida.</strong> Motivo: {banned.reason}. No puedes publicar, comprar ni enviar mensajes.
          </span>
        </div>
      )}
    </>
  )
}

/* ───────────────────────── Consejos de seguridad ───────────────────────── */

export function SafetyTips({ variant = 'listing' }: { variant?: 'listing' | 'checkout' }) {
  const tips =
    variant === 'checkout'
      ? [
          'Coordina la entrega por los mensajes de IslaMercado: así queda constancia.',
          'Si pagas por Transfermóvil o Zelle, guarda el comprobante y el número de transacción.',
          'Para artículos caros, prefiere “contra entrega” o ver el producto antes de pagar.',
          'Nunca compartas códigos que te lleguen por SMS ni tu PIN bancario.',
        ]
      : [
          'Desconfía de precios demasiado bajos o de vendedores con prisa.',
          'No pagues por adelantado a desconocidos: mejor en persona o contra entrega.',
          'Revisa el producto antes de pagar y queda en un lugar público y concurrido.',
          'Nadie de IslaMercado te pedirá tu contraseña ni códigos por WhatsApp.',
        ]
  return (
    <div className="safety-tips">
      <div className="safety-head">
        <ShieldCheck size={18} /> {variant === 'checkout' ? 'Compra con seguridad' : 'Consejos para comprar seguro'}
      </div>
      <ul>
        {tips.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  )
}

/* ───────────────────────── Denunciar ───────────────────────── */

export const REPORT_REASONS: Array<[string, string]> = [
  ['estafa', 'Posible estafa o fraude'],
  ['prohibido', 'Producto prohibido o ilegal'],
  ['falso', 'Información falsa o engañosa'],
  ['spam', 'Spam o anuncio repetido'],
  ['ofensivo', 'Contenido ofensivo'],
  ['otro', 'Otro motivo'],
]

export function reasonLabel(id: string) {
  return REPORT_REASONS.find(([k]) => k === id)?.[1] ?? id
}

export function ReportButton({
  listingId,
  userId,
  label = 'Denunciar',
  compact = false,
}: {
  listingId?: string
  userId?: string
  label?: string
  compact?: boolean
}) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  if (user && userId && user.id === userId) return null

  async function send() {
    setError('')
    if (!reason) return setError('Elige un motivo.')
    setSending(true)
    const { error: err } = await supabase.rpc('report_content', {
      p_listing: listingId ?? null,
      p_user: listingId ? null : userId ?? null,
      p_reason: reason,
      p_details: details.trim() || null,
    })
    setSending(false)
    if (err) return setError(err.message)
    setSent(true)
  }

  if (!open)
    return (
      <button type="button" className={`report-link ${compact ? 'compact' : ''}`} onClick={() => setOpen(true)}>
        <Flag size={14} /> {label}
      </button>
    )

  return (
    <div className="report-box">
      <div className="report-head">
        <strong>
          <Flag size={15} /> {listingId ? 'Denunciar este anuncio' : 'Denunciar a este usuario'}
        </strong>
        <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Cerrar">
          <X size={16} />
        </button>
      </div>
      {!user ? (
        <p className="muted small">
          <Link to="/entrar">Inicia sesión</Link> para enviar una denuncia.
        </p>
      ) : sent ? (
        <Alert kind="success">Gracias. El equipo de IslaMercado revisará tu denuncia lo antes posible.</Alert>
      ) : (
        <>
          <div className="report-reasons">
            {REPORT_REASONS.map(([id, text]) => (
              <label key={id} className={`report-reason ${reason === id ? 'on' : ''}`}>
                <input type="radio" name="report-reason" value={id} checked={reason === id} onChange={() => setReason(id)} />
                {text}
              </label>
            ))}
          </div>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder={reason === 'otro' ? 'Cuéntanos qué pasó (obligatorio)' : 'Detalles (opcional): qué pasó, cuándo, etc.'}
          />
          {error && <Alert kind="error">{error}</Alert>}
          <div className="report-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={send} disabled={sending}>
              {sending ? 'Enviando…' : 'Enviar denuncia'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

/* ───────────────────────── Verificación en 2 pasos (TOTP) ───────────────────────── */

interface Factor {
  id: string
  factor_type: string
  friendly_name?: string | null
  status: string
  created_at: string
}

/**
 * Huella / Face ID / llave de seguridad (WebAuthn) como segundo paso.
 * Ponlo en true cuando esté activado en Supabase → Authentication → Multi-Factor → WebAuthn
 * (RP ID chainff17.github.io, origen https://chainff17.github.io). Hoy el servidor lo rechaza
 * (mfa_webauthn_enroll_not_enabled), así que la opción se oculta.
 */
const PASSKEY_ENABLED = false

export function TwoFactorPanel({ highlight = false }: { highlight?: boolean }) {
  const { refresh } = useSeller()
  const [factors, setFactors] = useState<Factor[] | null>(null)
  const [mode, setMode] = useState<null | 'totp' | 'passkey'>(null)
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string; uri: string } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [copied, setCopied] = useState(false)
  const passkeySupported = PASSKEY_ENABLED && typeof window !== 'undefined' && 'PublicKeyCredential' in window

  async function load() {
    const { data, error: err } = await supabase.auth.mfa.listFactors()
    if (err) return setError(err.message)
    setFactors((data?.all ?? []).filter((f) => f.factor_type === 'totp' || f.factor_type === 'webauthn') as Factor[])
  }
  useEffect(() => {
    load()
  }, [])

  async function cleanupUnverified() {
    for (const f of factors ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
  }

  async function done(msg: string) {
    setMode(null)
    setEnroll(null)
    setCode('')
    setOk(msg)
    await load()
    await refresh()
  }

  /* ── Código de 6 dígitos (TOTP) ── */
  async function startTotp() {
    setError('')
    setOk('')
    setBusy(true)
    await cleanupUnverified()
    const { data, error: err } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `Códigos · ${deviceName()} · ${new Date().toLocaleString('es')}`,
      issuer: 'IslaMercado',
    })
    setBusy(false)
    if (err || !data) return setError(authErrorEs(err, 'No se pudo iniciar la configuración.'))
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri })
    setMode('totp')
  }

  async function confirmTotp() {
    if (!enroll) return
    setError('')
    setBusy(true)
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: enroll.id, code: code.replace(/\s/g, '') })
    setBusy(false)
    if (err) return setError('El código no es correcto. Comprueba que la hora del teléfono es automática e inténtalo de nuevo.')
    await done('¡Listo! La verificación en 2 pasos está activada con códigos de 6 dígitos.')
  }

  async function copySecret() {
    if (!enroll) return
    try {
      await navigator.clipboard.writeText(enroll.secret)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      /* el usuario puede copiarla a mano */
    }
  }

  /* ── Huella, Face ID o llave (WebAuthn / passkey) ── */
  async function startPasskey() {
    setError('')
    setOk('')
    setMode('passkey')
    setBusy(true)
    await cleanupUnverified()
    const { error: err } = await supabase.auth.mfa.webauthn.register({
      friendlyName: `${deviceName()} · ${new Date().toLocaleString('es')}`,
    })
    setBusy(false)
    if (err) {
      setMode(null)
      return setError(passkeyErrorEs(err))
    }
    await done('¡Listo! A partir de ahora confirmarás que eres tú con la huella, Face ID o el bloqueo de pantalla de este dispositivo.')
  }

  async function remove(f: Factor) {
    const others = verified.filter((x) => x.id !== f.id).length
    const msg = others
      ? `¿Quitar «${factorLabel(f)}»? Seguirás protegido con tu otro método.`
      : '¿Desactivar la verificación en 2 pasos? Tu cuenta quedará menos protegida.'
    if (!window.confirm(msg)) return
    setError('')
    setOk('')
    const { error: err } = await supabase.auth.mfa.unenroll({ factorId: f.id })
    if (err)
      return setError(
        /aal2/i.test(err.message) ? 'Para quitarlo, cierra sesión y vuelve a entrar confirmando con tu verificación en 2 pasos.' : err.message,
      )
    setOk(others ? 'Método quitado.' : 'Verificación en 2 pasos desactivada.')
    await load()
    await refresh()
  }

  const verified = (factors ?? []).filter((f) => f.status === 'verified')
  const hasPasskey = verified.some((f) => f.factor_type === 'webauthn')
  const hasTotp = verified.some((f) => f.factor_type === 'totp')
  const mobile = typeof navigator !== 'undefined' && /iphone|ipad|android/i.test(navigator.userAgent)

  return (
    <div className={`card security-card ${highlight && verified.length === 0 ? 'security-warn' : ''}`}>
      <h3 className="card-h">
        <ShieldCheck size={18} /> Verificación en 2 pasos
      </h3>
      <p className="muted small">
        Además de tu contraseña, al entrar confirmarás que eres tú. Así nadie puede usar tu cuenta aunque descubra tu
        contraseña. Elige el método que te resulte más cómodo — puedes activar varios.
      </p>
      {highlight && verified.length === 0 && (
        <Alert kind="error">
          <AlertTriangle size={14} /> Eres administrador: la verificación en 2 pasos es obligatoria para usar el panel.
        </Alert>
      )}

      {factors === null ? (
        <p className="muted small">Cargando…</p>
      ) : (
        <>
          {verified.length > 0 && (
            <div className="mfa-on">
              <span className="status-pill st-active">Activada</span>
              {verified.map((f) => (
                <div key={f.id} className="mfa-row">
                  <span className="mfa-row-name">
                    {f.factor_type === 'webauthn' ? <Fingerprint size={16} /> : <KeyRound size={16} />}
                    {factorLabel(f)}
                  </span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(f)}>
                    Quitar
                  </button>
                </div>
              ))}
              {verified.length === 1 && (
                <p className="muted small">
                  Consejo: añade un segundo método (por ejemplo en otro dispositivo) por si pierdes o cambias el teléfono.
                </p>
              )}
            </div>
          )}

          {mode === 'totp' && enroll ? (
            <div className="mfa-enroll">
              {mobile && (
                <>
                  <p className="small">
                    <strong>1.</strong> Toca el botón: tu teléfono abrirá su gestor de contraseñas o tu app de códigos para
                    guardar IslaMercado.
                  </p>
                  <a className="btn btn-outline btn-block" href={enroll.uri}>
                    <KeyRound size={16} /> Añadir a este teléfono
                  </a>
                  <p className="muted small">Si no se abre nada, usa el código QR desde otro dispositivo o copia la clave de abajo.</p>
                </>
              )}
              {!mobile && (
                <p className="small">
                  <strong>1.</strong> Escanea este código QR con la cámara del móvil o con tu app de códigos:
                </p>
              )}
              <img src={enroll.qr} alt="Código QR para guardar IslaMercado en tu app de códigos" width={180} height={180} />
              <p className="muted small">
                ¿Prefieres escribirla? Clave: <code className="mfa-secret">{enroll.secret}</code>{' '}
                <button type="button" className="btn btn-ghost btn-sm" onClick={copySecret}>
                  <Copy size={14} /> {copied ? 'Copiada' : 'Copiar'}
                </button>
              </p>
              <details className="mfa-apps">
                <summary>¿Dónde guardo el código? (no hace falta Google Authenticator)</summary>
                <ul>
                  <li>
                    <strong>iPhone / iPad:</strong> ya viene incluido. Al tocar «Añadir a este teléfono» se guarda en la app
                    <em> Contraseñas</em> (o en Ajustes → Contraseñas). En un iPhone sin el botón: abre la cámara y apunta al QR.
                  </li>
                  <li>
                    <strong>Gestores de contraseñas:</strong> Bitwarden, 1Password, Proton Pass, Dashlane, Keeper, Samsung Pass…
                  </li>
                  <li>
                    <strong>Apps de códigos:</strong> Microsoft Authenticator, Authy, 2FAS, Aegis, FreeOTP, Ente Auth, o
                    Google Authenticator.
                  </li>
                </ul>
              </details>
              <p className="small">
                <strong>2.</strong> Escribe el código de 6 dígitos que te muestra:
              </p>
              <div className="mfa-code-row">
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="otp-input"
                />
                <button type="button" className="btn btn-primary" onClick={confirmTotp} disabled={busy || code.length !== 6}>
                  Activar
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => (setMode(null), setEnroll(null))}>
                  Cancelar
                </button>
              </div>
            </div>
          ) : mode === 'passkey' ? (
            <p className="muted small">Sigue las indicaciones de tu dispositivo (huella, Face ID, PIN o llave de seguridad)…</p>
          ) : (
            <div className="mfa-options">
              <p className="small mfa-options-title">{verified.length ? 'Añadir otro método' : 'Elige cómo quieres confirmar que eres tú'}</p>
              {passkeySupported && (
                <button type="button" className="mfa-option" onClick={startPasskey} disabled={busy}>
                  <Fingerprint size={22} />
                  <span>
                    <strong>Huella, Face ID o bloqueo de pantalla</strong>
                    <span className="muted small">
                      {hasPasskey
                        ? 'Añade otro dispositivo (otro móvil, tu ordenador o una llave de seguridad).'
                        : 'Lo más fácil: usa el desbloqueo de tu móvil u ordenador. No hay que instalar nada.'}
                    </span>
                  </span>
                </button>
              )}
              <button type="button" className="mfa-option" onClick={startTotp} disabled={busy}>
                <KeyRound size={22} />
                <span>
                  <strong>Código de 6 dígitos</strong>
                  <span className="muted small">
                    {hasTotp
                      ? 'Añade otra app o dispositivo de códigos.'
                      : 'Con el gestor de contraseñas del iPhone, Bitwarden, Microsoft Authenticator, Authy u otra app de códigos.'}
                  </span>
                </span>
              </button>
            </div>
          )}
        </>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      {ok && <Alert kind="success">{ok}</Alert>}
    </div>
  )
}

function deviceName(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  if (/iphone/i.test(ua)) return 'iPhone'
  if (/ipad/i.test(ua)) return 'iPad'
  if (/android/i.test(ua)) return 'Android'
  if (/macintosh|mac os/i.test(ua)) return 'Mac'
  if (/windows/i.test(ua)) return 'Windows'
  if (/linux/i.test(ua)) return 'Linux'
  return 'Dispositivo'
}

function factorLabel(f: Factor): string {
  // friendly_name: «Códigos · iPhone · fecha» o «iPhone · fecha»
  const parts = (f.friendly_name || '').split(' · ').filter((x) => x && x !== 'Códigos')
  const device = parts.length > 1 ? parts[0] : parts[0] && !/\d/.test(parts[0]) ? parts[0] : ''
  const kind = f.factor_type === 'webauthn' ? 'Huella / Face ID' : 'Código de 6 dígitos'
  return device ? `${kind} · ${device}` : kind
}

function passkeyErrorEs(err: unknown): string {
  const e = err as { name?: string; code?: string; message?: string }
  const msg = `${e?.name ?? ''} ${e?.code ?? ''} ${e?.message ?? ''}`
  if (/NotAllowed|cancel|abort|timed? ?out/i.test(msg))
    return 'Se canceló o se agotó el tiempo. Inténtalo de nuevo y confirma con tu huella, Face ID o PIN.'
  if (/InvalidState|already registered|excludeCredentials/i.test(msg))
    return 'Este dispositivo ya está registrado en tu cuenta.'
  if (/not.?enabled|disabled|webauthn_enroll|unsupported factor|factor type/i.test(msg))
    return 'Esta opción todavía no está activada en IslaMercado. Usa de momento el código de 6 dígitos.'
  if (/aal2|insufficient/i.test(msg)) return 'Primero confirma con tu método actual: cierra sesión y vuelve a entrar.'
  if (/NotSupported|SecurityError|rp ?id|origin/i.test(msg))
    return 'Este navegador o dispositivo no permite usar huella / Face ID aquí. Prueba con el código de 6 dígitos.'
  return authErrorEs(err, 'No se pudo registrar el dispositivo. Prueba con el código de 6 dígitos.')
}

/** Pide la verificación en 2 pasos para elevar la sesión (login o acceso al panel). */
export function MfaChallenge({ onDone, title, children }: { onDone: () => void; title?: string; children?: ReactNode }) {
  const { verifyMfa } = useAuth()
  const [factors, setFactors] = useState<Factor[] | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data }) => {
      setFactors(((data?.all ?? []) as Factor[]).filter((f) => f.status === 'verified'))
    })
  }, [])

  const passkeys = (factors ?? []).filter((f) => f.factor_type === 'webauthn')
  const hasTotp = factors === null || factors.some((f) => f.factor_type === 'totp')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await verifyMfa(code)
      onDone()
    } catch {
      setError('El código no es correcto o ya venció. Usa el código que se muestra ahora mismo.')
    } finally {
      setBusy(false)
    }
  }

  async function usePasskey(factorId: string) {
    setError('')
    setBusy(true)
    const { error: err } = await supabase.auth.mfa.webauthn.authenticate({ factorId })
    setBusy(false)
    if (err) return setError(passkeyErrorEs(err))
    onDone()
  }

  return (
    <form className="mfa-challenge" onSubmit={submit}>
      <h2>
        <ShieldCheck size={20} /> {title ?? 'Verificación en 2 pasos'}
      </h2>
      {children ?? <p className="auth-sub">Confirma que eres tú para terminar de entrar.</p>}
      {passkeys.map((f) => (
        <button key={f.id} type="button" className="btn btn-primary btn-block btn-lg" onClick={() => usePasskey(f.id)} disabled={busy}>
          <Fingerprint size={18} /> {passkeys.length > 1 ? factorLabel(f) : 'Usar huella / Face ID'}
        </button>
      ))}
      {passkeys.length > 0 && hasTotp && <div className="auth-divider"><span>o con tu código</span></div>}
      {hasTotp && (
        <>
          <p className="muted small">Escribe el código de 6 dígitos que muestra tu gestor de contraseñas o app de códigos.</p>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus={passkeys.length === 0}
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="123456"
            className="otp-input otp-lg"
          />
          <button
            type="submit"
            className={`btn ${passkeys.length ? 'btn-outline' : 'btn-primary'} btn-block btn-lg`}
            disabled={busy || code.length !== 6}
          >
            {busy ? 'Verificando…' : 'Verificar código'}
          </button>
        </>
      )}
      {error && <Alert kind="error">{error}</Alert>}
    </form>
  )
}

/** Insignia de vendedor verificado por el equipo de IslaMercado */
export function VerifiedBadge({ verified, size = 'md' }: { verified: boolean; size?: 'sm' | 'md' }) {
  if (!verified)
    return size === 'sm' ? (
      <span className="unverified-note" title="El equipo todavía no ha comprobado el teléfono y la identidad de este vendedor">
        Sin verificar
      </span>
    ) : null
  return (
    <span className={`verified-chip ${size === 'sm' ? 'is-sm' : ''}`} title="Teléfono e identidad comprobados por el equipo de IslaMercado">
      <BadgeCheck size={size === 'sm' ? 12 : 14} /> Verificado
    </span>
  )
}

/* ───────────────────────── Cierre de sesión por inactividad ───────────────────────── */

const IDLE_KEY = 'im_last_activity'
/** Minutos sin actividad antes de cerrar la sesión */
export const IDLE_MINUTES = { user: 120, admin: 15 }

/**
 * Cierra la sesión tras un tiempo sin usar la web (también si se cerró la pestaña y se vuelve más tarde).
 * Administradores: 15 minutos. Resto: 2 horas. La actividad se comparte entre pestañas.
 */
export function IdleLogout() {
  const { user, signOut, setNotice } = useAuth()
  const { adminRole } = useSeller()
  const limitMs = (adminRole ? IDLE_MINUTES.admin : IDLE_MINUTES.user) * 60_000

  useEffect(() => {
    if (!user) return
    let lastWrite = 0
    const now = () => Date.now()
    const read = () => Number(localStorage.getItem(IDLE_KEY) || 0)
    const touch = () => {
      const t = now()
      if (t - lastWrite < 15_000) return
      lastWrite = t
      try {
        localStorage.setItem(IDLE_KEY, String(t))
      } catch {
        /* modo privado */
      }
    }
    const check = () => {
      const last = read()
      if (last && now() - last > limitMs) {
        localStorage.removeItem(IDLE_KEY)
        signOut()
          .catch(() => {})
          .finally(() =>
            setNotice(
              `Cerramos tu sesión tras ${adminRole ? IDLE_MINUTES.admin + ' minutos' : IDLE_MINUTES.user / 60 + ' horas'} sin actividad, para proteger tu cuenta. Vuelve a entrar cuando quieras.`,
            ),
          )
      }
    }
    // Al volver a abrir la web: si pasó demasiado tiempo, se cierra la sesión.
    // Un inicio de sesión reciente cuenta como actividad (evita cerrar justo después de entrar).
    let cancelled = false
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return
      const signedIn = Date.parse(data.session?.user?.last_sign_in_at ?? '') || 0
      if (signedIn > read()) {
        try {
          localStorage.setItem(IDLE_KEY, String(signedIn))
        } catch {
          /* modo privado */
        }
      }
      check()
      touch()
    })
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove'] as const
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    document.addEventListener('visibilitychange', onVisible)
    const id = window.setInterval(check, 30_000)
    return () => {
      cancelled = true
      events.forEach((e) => window.removeEventListener(e, touch))
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(id)
    }
  }, [user, limitMs, adminRole, signOut, setNotice])

  return null
}
