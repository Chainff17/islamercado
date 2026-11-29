import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Alert } from '../components/Pagination'
import { MfaChallenge, PasswordInput } from '../components/Security'
import { Captcha, CAPTCHA_WAIT } from '../components/Captcha'
import { CAPTCHA_ENABLED } from '../lib/captcha'
import { authErrorEs } from '../lib/authSecurity'

export default function Login() {
  const { signIn, resendConfirmation, notice, setNotice } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [unconfirmed, setUnconfirmed] = useState(false)
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)
  const [mfa, setMfa] = useState(false)
  const [captcha, setCaptcha] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setInfo('')
    setUnconfirmed(false)
    setNotice('')
    if (CAPTCHA_ENABLED && !captcha) return setError(CAPTCHA_WAIT)
    setLoading(true)
    try {
      const { mfaRequired } = await signIn(email.trim(), password, captcha ?? undefined)
      if (mfaRequired) setMfa(true)
      else navigate('/')
    } catch (err) {
      const raw = err instanceof Error ? err.message : ''
      setUnconfirmed(/email not confirmed/i.test(raw))
      setError(authErrorEs(err, 'No se pudo iniciar sesión.'))
    } finally {
      setLoading(false)
      setCaptchaReset((n) => n + 1)
    }
  }

  async function resend() {
    setError('')
    if (CAPTCHA_ENABLED && !captcha) return setError(CAPTCHA_WAIT)
    try {
      await resendConfirmation(email.trim(), captcha ?? undefined)
      setUnconfirmed(false)
      setInfo('Te enviamos un nuevo enlace de confirmación. Revisa tu correo (y la carpeta de spam).')
    } catch (err) {
      setError(authErrorEs(err))
    } finally {
      setCaptchaReset((n) => n + 1)
    }
  }

  if (mfa)
    return (
      <div className="auth-wrap">
        <div className="auth-card">
          <MfaChallenge onDone={() => navigate('/')} />
          <p className="auth-foot">
            ¿Perdiste el acceso a tu app? Escribe al administrador para recuperar tu cuenta.
          </p>
        </div>
      </div>
    )

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>Iniciar sesión</h1>
        <p className="auth-sub">Accede a tus publicaciones, mensajes y favoritos.</p>

        {notice && <Alert kind="info">{notice}</Alert>}

        <label className="field">
          <span>Correo electrónico</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@correo.com"
            autoComplete="email"
            required
          />
        </label>

        <label className="field">
          <span className="field-row">
            Contraseña
            <Link to="/recuperar" className="field-link">
              ¿La olvidaste?
            </Link>
          </span>
          <PasswordInput value={password} onChange={setPassword} />
        </label>

        <Captcha onToken={setCaptcha} resetKey={captchaReset} />

        {error && (
          <Alert kind="error">
            {error}
            {unconfirmed && (
              <>
                {' '}
                <button type="button" className="link-btn" onClick={resend}>
                  Reenviar correo de confirmación
                </button>
              </>
            )}
          </Alert>
        )}
        {info && <Alert kind="success">{info}</Alert>}

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
          {loading ? 'Ingresando…' : 'Iniciar sesión'}
        </button>

        <p className="auth-foot">
          ¿No tienes cuenta? <Link to="/registro">Regístrate aquí</Link>
        </p>
      </form>
    </div>
  )
}
