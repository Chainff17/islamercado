import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Download, LifeBuoy, Monitor, PlayCircle, Smartphone } from 'lucide-react'
import DemoPlayer from '../components/DemoPlayer'
import { FEATURE_DEMOS, INSTALL_DEMOS, type Demo } from '../components/HelpScenes'
import { startTour } from '../components/Tour'
import { useInstall, type Platform } from '../lib/install'
import { CONTACT_EMAIL, mailto } from '../lib/site'

/** /ayuda — Cómo funciona IslaMercado: guías animadas + instalar la app. */

const PLATFORM_TABS: Array<{ id: Platform; label: string; Icon: typeof Smartphone }> = [
  { id: 'android', label: 'Android', Icon: Smartphone },
  { id: 'ios', label: 'iPhone / iPad', Icon: Smartphone },
  { id: 'desktop', label: 'Ordenador', Icon: Monitor },
]

function DemoSection({ demo, flip }: { demo: Demo; flip?: boolean }) {
  return (
    <section id={`tema-${demo.id}`} className={`help-section card ${flip ? 'is-flip' : ''}`}>
      <header className="help-section-h">
        <span className="help-ic">
          <demo.Icon size={20} strokeWidth={1.7} />
        </span>
        <div>
          <h2>{demo.title}</h2>
          <p>{demo.desc}</p>
        </div>
        {demo.link && (
          <Link to={demo.link.to} className="btn btn-outline btn-sm help-go">
            {demo.link.label} <ArrowRight size={14} />
          </Link>
        )}
      </header>
      <DemoPlayer steps={demo.steps} render={demo.render} frame={demo.frame} label={`Pasos: ${demo.title}`} />
    </section>
  )
}

export default function Help() {
  const [params] = useSearchParams()
  const { canPrompt, installed, platform, install } = useInstall()
  const [tab, setTab] = useState<Platform>(platform)
  const tema = params.get('tema')

  // ?tema=instalar | buscar | comprar… → desplazarse a esa guía
  useEffect(() => {
    if (!tema) return
    const id = tema === 'instalar' ? 'tema-instalar' : `tema-${tema}`
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
    return () => window.clearTimeout(t)
  }, [tema])

  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const installDemo = INSTALL_DEMOS[tab]

  return (
    <div className="page help-page">
      <div className="help-hero">
        <div>
          <h1 className="page-title">
            <LifeBuoy size={26} strokeWidth={1.6} className="title-icon" /> Cómo funciona IslaMercado
          </h1>
          <p className="page-sub">Guías animadas de un minuto. Toca un paso para verlo, o deja que se reproduzcan solas.</p>
          <div className="help-hero-actions">
            <button type="button" className="btn btn-primary" onClick={startTour}>
              <PlayCircle size={17} /> Repetir la guía interactiva
            </button>
            {!installed && (
              <button type="button" className="btn btn-outline" onClick={() => go('tema-instalar')}>
                <Download size={17} /> Instalar la app
              </button>
            )}
          </div>
        </div>
      </div>

      <nav className="help-topics" aria-label="Temas">
        <button type="button" onClick={() => go('tema-instalar')}>
          <Download size={14} /> Instalar app
        </button>
        {FEATURE_DEMOS.map((d) => (
          <button key={d.id} type="button" onClick={() => go(`tema-${d.id}`)}>
            <d.Icon size={14} /> {d.title}
          </button>
        ))}
      </nav>

      {/* ---------- Instalar ---------- */}
      <section id="tema-instalar" className="help-section help-install card">
        <header className="help-section-h">
          <span className="help-ic help-ic-strong">
            <Download size={20} strokeWidth={1.8} />
          </span>
          <div>
            <h2>Instala IslaMercado como app</h2>
            <p>
              Ponla en la pantalla de inicio del teléfono o en el escritorio del ordenador: abre al momento, gasta menos datos,
              funciona con mala conexión y te avisa de mensajes y ventas.
            </p>
          </div>
        </header>

        {installed ? (
          <div className="help-installed">
            <CheckCircle2 size={20} /> ¡Ya estás usando IslaMercado como app instalada!
          </div>
        ) : canPrompt ? (
          <div className="help-install-now">
            <span>Tu navegador permite instalarla con un toque:</span>
            <button type="button" className="btn btn-primary" onClick={() => install()}>
              <Download size={16} /> Instalar ahora
            </button>
          </div>
        ) : null}

        <div className="help-tabs" role="tablist" aria-label="Dispositivo">
          {PLATFORM_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? 'is-on' : ''}
              onClick={() => setTab(t.id)}
            >
              <t.Icon size={15} /> {t.label}
              {platform === t.id && <small>tu equipo</small>}
            </button>
          ))}
        </div>

        <DemoPlayer key={tab} steps={installDemo.steps} render={installDemo.render} frame={installDemo.frame} label={`Pasos: ${installDemo.title}`} />

        <p className="help-note">
          {tab === 'android' && 'En Samsung Internet: menú ≡ → «Añadir página a» → «Pantalla de inicio».'}
          {tab === 'ios' && 'Tiene que ser en Safari: en Chrome para iPhone toca Compartir → «Añadir a pantalla de inicio» (iOS 16.4 o superior).'}
          {tab === 'desktop' &&
            'En Edge también puedes ir a menú ··· → Aplicaciones → «Instalar este sitio como aplicación». En Mac con Safari: Archivo → «Añadir al Dock».'}
        </p>
      </section>

      {/* ---------- Funciones ---------- */}
      {FEATURE_DEMOS.map((d, n) => (
        <DemoSection key={d.id} demo={d} flip={n % 2 === 1} />
      ))}

      <div className="help-more card">
        <div>
          <h2>¿Te quedó alguna duda?</h2>
          <p>
            Lee los consejos para <Link to="/seguridad">comprar y vender seguro</Link>, los{' '}
            <Link to="/terminos">Términos</Link> y la <Link to="/privacidad">Privacidad</Link>. Si no encuentras la respuesta,
            escríbenos a <a href={mailto('Ayuda con IslaMercado')}>{CONTACT_EMAIL}</a>.
          </p>
        </div>
        <button type="button" className="btn btn-outline" onClick={startTour}>
          <PlayCircle size={16} /> Ver la guía otra vez
        </button>
      </div>
    </div>
  )
}
