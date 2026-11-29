import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Gift, MailCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Alert } from '../components/Pagination'
import { PasswordInput, PasswordStrength } from '../components/Security'
import { authErrorEs, checkPassword, maskEmail } from '../lib/authSecurity'
import { Captcha, CAPTCHA_WAIT } from '../components/Captcha'
import { CAPTCHA_ENABLED } from '../lib/captcha'

const INVITE_KEY = 'im_invite'
const RESERVED = /^(admin|administra|islamercado|isla_mercado|soporte|moderador|staff|oficial|verificad)/i

export default function Register() {
  const { signUp, resendConfirmation } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '', terms: false })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [resent, setResent] = useState('')
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)
  const [params] = useSearchParams()
  const [invite, setInvite] = useState(() => {
    const fromUrl = (params.get('invite') ?? '').replace(/\D/g, '')
    try {
      if (fromUrl) localStorage.setItem(INVITE_KEY, fromUrl)
      return fromUrl || localStorage.getItem(INVITE_KEY) || ''
    } catch {
      return fromUrl
    }
  })

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const username = form.username.trim()
    const email = form.email.trim().toLowerCase()
    if (username.length < 3) return setError('El nombre de usuario debe tener al menos 3 caracteres.')
    if (!/^[\p{L}\p{N} ._-]+$/u.test(username)) return setError('El nombre de usuario solo puede tener letras, números, espacios, puntos, guiones.')
    if (RESERVED.test(username)) return setError('Ese nombre de usuario está reservado. Elige otro.')
    const pw = checkPassword(form.password, [username, email.split('@')[0]])
    if (!pw.ok) return setError(`La contraseña no es segura: ${pw.issues.join(', ').toLowerCase()}.`)
    if (form.password !== form.confirm) return setError('Las contraseñas no coinciden.')
    if (!form.terms) return setError('Debes aceptar las normas de la comunidad.')
    if (invite && !/^[1-9]\d{11}$/.test(invite)) return setError('El código de invitación debe tener 12 dígitos (es el número de usuario de quien te invitó). Puedes dejarlo vacío.')
    if (CAPTCHA_ENABLED && !captcha) return setError(CAPTCHA_WAIT)

    setLoading(true)
    try {
      const { needsConfirmation } = await signUp(email, form.password, username, captcha ?? undefined, /^[1-9]\d{11}$/.test(invite) ? invite : undefined)
      if (needsConfirmation) setSentTo(email)
      else navigate('/')
    } catch (err) {
      setError(authErrorEs(err, 'No se pudo crear la cuenta.'))
    } finally {
      setLoading(false)
      setCaptchaReset((n) => n + 1)
    }
  }

  async function resend() {
    setResent('')
    setError('')
    if (CAPTCHA_ENABLED && !captcha) return setError(CAPTCHA_WAIT)
    try {
      await resendConfirmation(sentTo, captcha ?? undefined)
      setResent('Listo, te enviamos otro correo.')
    } catch (err) {
      setError(authErrorEs(err))
    } finally {
      setCaptchaReset((n) => n + 1)
    }
  }

  if (sentTo)
    return (
      <div className="auth-wrap">
        <div className="auth-card auth-done">
          <span className="auth-done-icon">
            <MailCheck size={30} strokeWidth={1.6} />
          </span>
          <h1>Confirma tu correo</h1>
          <p className="auth-sub">
            Te enviamos un enlace a <strong>{maskEmail(sentTo)}</strong>. Ábrelo para activar tu cuenta y después inicia
            sesión.
          </p>
          <ul className="auth-checklist">
            <li>Revisa también la carpeta de <strong>spam</strong> o “promociones”.</li>
            <li>El enlace vence en 1 hora.</li>
            <li>Si ya tenías cuenta con este correo, inicia sesión o recupera tu contraseña.</li>
          </ul>
          <Captcha onToken={setCaptcha} resetKey={captchaReset} />
          {resent && <Alert kind="success">{resent}</Alert>}
          {error && <Alert kind="error">{error}</Alert>}
          <button type="button" className="btn btn-outline btn-block" onClick={resend}>
            Reenviar correo
          </button>
          <Link to="/entrar" className="btn btn-primary btn-block">
            Ir a iniciar sesión
          </Link>
        </div>
      </div>
    )

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>Crear cuenta</h1>
        <p className="auth-sub">Regístrate para publicar y contactar con vendedores.</p>
        {invite && (
          <div className="invite-banner">
            <Gift size={18} /> Te invitó un vendedor de IslaMercado. ¡Bienvenido!
          </div>
        )}

        <label className="field">
          <span>Nombre de usuario</span>
          <input
            type="text"
            value={form.username}
            onChange={(e) => update('username', e.target.value)}
            placeholder="mario"
            autoComplete="username"
            maxLength={40}
            required
          />
        </label>

        <label className="field">
          <span>Correo electrónico</span>
          <input
            type="email"
            value={form.email}
            onChange={(e) => update('email', e.target.value)}
            placeholder="tu@correo.com"
            autoComplete="email"
            required
          />
        </label>

        <label className="field">
          <span>Contraseña</span>
          <PasswordInput
            value={form.password}
            onChange={(v) => update('password', v)}
            placeholder="Mínimo 8 caracteres"
            autoComplete="new-password"
          />
          <PasswordStrength password={form.password} context={[form.username, form.email.split('@')[0]]} />
        </label>

        <label className="field">
          <span>Confirmar contraseña</span>
          <PasswordInput value={form.confirm} onChange={(v) => update('confirm', v)} autoComplete="new-password" />
        </label>

        <label className="field">
          <span>Código de invitación <small className="muted">(opcional)</small></span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={15}
            placeholder="Número de usuario de quien te invitó"
            value={invite}
            onChange={(e) => setInvite(e.target.value.replace(/[^\d ]/g, '').replace(/\s/g, ''))}
          />
        </label>

        <label className="check-row">
          <input type="checkbox" checked={form.terms} onChange={(e) => update('terms', e.target.checked)} />
          <span>
            Acepto los{' '}
            <Link to="/terminos" target="_blank">
              Términos y condiciones
            </Link>{' '}
            y la{' '}
            <Link to="/privacidad" target="_blank">
              Política de privacidad
            </Link>
            : no publicar productos prohibidos, no estafar ni hacer spam. Las cuentas que las incumplan serán suspendidas.
          </span>
        </label>

        <Captcha onToken={setCaptcha} resetKey={captchaReset} />

        {error && <Alert kind="error">{error}</Alert>}

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
          {loading ? 'Creando…' : 'Crear cuenta'}
        </button>

        <p className="auth-foot">
          ¿Ya tienes cuenta? <Link to="/entrar">Inicia sesión</Link>
        </p>
      </form>
    </div>
  )
}
