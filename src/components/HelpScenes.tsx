import type { ReactNode } from 'react'
import {
  ArrowUpCircle,
  Bell,
  BellPlus,
  BellRing,
  Gift,
  Bike,
  Camera,
  Check,
  ChevronLeft,
  Download,
  Heart,
  HelpCircle,
  KeyRound,
  Lock,
  MapPin,
  MessageCircle,
  MonitorDown,
  MoreVertical,
  Plus,
  Receipt,
  Search,
  Send,
  Share,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sofa,
  SquarePlus,
  Store,
  Tv,
  Upload,
  User,
  Wifi,
  type LucideIcon,
} from 'lucide-react'
import type { DemoStep } from './DemoPlayer'

/* ------------------------------------------------------------------------------------------
 * Piezas de las mini-pantallas (dibujadas con HTML/CSS, sin imágenes)
 * ---------------------------------------------------------------------------------------- */

const ICON = `${import.meta.env.BASE_URL}icons/icon-192.png`

function StatusBar({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`dm-status ${dark ? 'is-dark' : ''}`}>
      <span>9:41</span>
      <span className="dm-status-r">
        <Wifi size={9} /> ▮▮▮
      </span>
    </div>
  )
}

function AppBar({ cart = 0, bell = 0, back }: { cart?: number; bell?: number; back?: string }) {
  return (
    <div className="dm-appbar">
      {back ? (
        <span className="dm-back">
          <ChevronLeft size={12} /> {back}
        </span>
      ) : (
        <span className="dm-brand">
          <img src={ICON} alt="" /> IslaMercado
        </span>
      )}
      <span className="dm-appbar-icons">
        <span className="dm-ib">
          <Bell size={11} />
          {bell > 0 && <i className="dm-badge">{bell}</i>}
        </span>
        <span className="dm-ib">
          <ShoppingBag size={11} />
          {cart > 0 && (
            <i className="dm-badge dm-bump" key={cart}>
              {cart}
            </i>
          )}
        </span>
        <span className="dm-plus">
          <Plus size={11} />
        </span>
      </span>
    </div>
  )
}

const PRODUCTS: Array<{ t: string; p: string; c: string; I: LucideIcon; prov: string }> = [
  { t: 'Motorina eléctrica', p: '1 450 USD', c: '#dfe9d5', I: Bike, prov: 'La Habana' },
  { t: 'iPhone 12 128 GB', p: '420 USD', c: '#e4e0f2', I: Smartphone, prov: 'Santiago' },
  { t: 'Sofá 3 plazas', p: '180 USD', c: '#f4e2d5', I: Sofa, prov: 'Holguín' },
  { t: 'TV 43" Smart', p: '310 USD', c: '#dbe8ef', I: Tv, prov: 'Matanzas' },
]

function Card({ i = 0, hl = false, row = false }: { i?: number; hl?: boolean; row?: boolean }) {
  const x = PRODUCTS[i % PRODUCTS.length]
  return (
    <div className={`dm-card ${row ? 'is-row' : ''} ${hl ? 'is-hl' : ''}`}>
      <div className="dm-img" style={{ background: x.c }}>
        <x.I size={row ? 16 : 20} strokeWidth={1.5} />
      </div>
      <div className="dm-card-b">
        <b>{x.p}</b>
        <span>{x.t}</span>
        <small>{x.prov}</small>
      </div>
    </div>
  )
}

function Btn({ children, kind = 'primary', hl = false, className = '' }: { children: ReactNode; kind?: 'primary' | 'outline' | 'wa'; hl?: boolean; className?: string }) {
  return <span className={`dm-btn dm-btn-${kind} ${hl ? 'is-hl' : ''} ${className}`}>{children}</span>
}

function Typing({ text, show = true, slow = false }: { text: string; show?: boolean; slow?: boolean }) {
  return show ? (
    <span className={`dm-type ${slow ? 'is-slow' : ''}`} style={{ ['--n' as string]: text.length }}>
      {text}
    </span>
  ) : null
}

function HomeScreen({ withApp, children, dark = true }: { withApp: boolean; children?: ReactNode; dark?: boolean }) {
  const colors = ['#5b8def', '#3ec27a', '#f2b33d', '#e9605a', '#9b6be0', '#47b8c8', '#ef8b3f', '#7d8590']
  return (
    <div className="dm-home">
      <StatusBar dark={dark} />
      <div className="dm-home-grid">
        {colors.map((c, n) => (
          <span key={n} className="dm-app">
            <i style={{ background: c }} />
            <small>&nbsp;</small>
          </span>
        ))}
        {withApp && (
          <span className="dm-app dm-pop">
            <img src={ICON} alt="" />
            <small>IslaMercado</small>
          </span>
        )}
      </div>
      {children}
    </div>
  )
}

function Done({ title, sub, Icon = Check }: { title: string; sub: string; Icon?: LucideIcon }) {
  return (
    <div className="dm-done">
      <span className="dm-done-ic">
        <Icon size={26} strokeWidth={2.2} />
      </span>
      <b>{title}</b>
      <span>{sub}</span>
    </div>
  )
}

function Field({ label, value, typing = false }: { label: string; value?: string; typing?: boolean }) {
  return (
    <div className="dm-field">
      <small>{label}</small>
      <div className="dm-input">{value ? typing ? <Typing text={value} /> : value : <span className="dm-ph">…</span>}</div>
    </div>
  )
}

/** Código QR de mentira (9×9) con las tres marcas de esquina, para la guía de 2 pasos. */
const QR_CELLS = Array.from({ length: 81 }, (_, n) => {
  const r = Math.floor(n / 9)
  const c = n % 9
  const inFinder = (r0: number, c0: number) => r >= r0 && r <= r0 + 2 && c >= c0 && c <= c0 + 2
  if (inFinder(0, 0) || inFinder(0, 6) || inFinder(6, 0)) return true
  if ((r === 3 && c < 3) || (c === 3 && r < 3) || (r === 3 && c > 5) || (c === 5 && r < 3) || (r === 5 && c < 3) || (c === 3 && r > 5)) return false
  return (r * 7 + c * 5 + r * c) % 3 === 0
})

/* ------------------------------------------------------------------------------------------
 * Guías
 * ---------------------------------------------------------------------------------------- */

export interface Demo {
  id: string
  title: string
  desc: string
  Icon: LucideIcon
  frame?: 'phone' | 'desktop'
  link?: { to: string; label: string }
  steps: DemoStep[]
  render: (s: number) => ReactNode
}

/* ---------- Instalar: Android ---------- */
export const installAndroid: Demo = {
  id: 'instalar-android',
  title: 'Instalar en Android',
  desc: 'Con Chrome, en menos de 10 segundos.',
  Icon: Smartphone,
  steps: [
    { caption: 'Abre IslaMercado en Chrome y toca el menú ⋮ (arriba a la derecha).', tap: [91, 6.3] },
    { caption: 'Elige «Instalar aplicación» o «Añadir a pantalla de inicio».', tap: [66, 24] },
    { caption: 'Confirma tocando «Instalar».', tap: [75, 58] },
    { caption: '¡Listo! El ícono de IslaMercado aparece en tu pantalla de inicio.', tap: [15.5, 40], dur: 3000 },
    { caption: 'Se abre a pantalla completa, como cualquier app.', dur: 3200 },
  ],
  render: (s) =>
    s <= 2 ? (
      <div className="dm-col">
        <StatusBar />
        <div className="dm-urlbar">
          <span className="dm-url">
            <Lock size={8} /> chainff17.github.io/islamercado
          </span>
          <MoreVertical size={12} />
        </div>
        <AppBar />
        <div className="dm-grid2">
          <Card i={0} />
          <Card i={1} />
          <Card i={2} />
          <Card i={3} />
        </div>
        {s === 1 && (
          <div className="dm-menu dm-in" style={{ top: '11%', right: '4%' }}>
            <span>Nueva pestaña</span>
            <span>Historial</span>
            <span className="is-hl">
              <Download size={10} /> Instalar aplicación
            </span>
            <span>Compartir…</span>
            <span>Configuración</span>
          </div>
        )}
        {s === 2 && (
          <div className="dm-overlay dm-fade">
            <div className="dm-dialog dm-in">
              <img src={ICON} alt="" className="dm-dialog-ic" />
              <b>¿Instalar aplicación?</b>
              <span>IslaMercado · chainff17.github.io</span>
              <div className="dm-dialog-a">
                <span>Cancelar</span>
                <span className="is-hl">Instalar</span>
              </div>
            </div>
          </div>
        )}
      </div>
    ) : s === 3 ? (
      <HomeScreen withApp />
    ) : (
      <div className="dm-col dm-fade">
        <StatusBar />
        <AppBar />
        <div className="dm-search-box">
          <Search size={10} /> Busca productos…
        </div>
        <div className="dm-grid2">
          <Card i={0} />
          <Card i={1} />
          <Card i={2} />
          <Card i={3} />
        </div>
        <span className="dm-tag-standalone">Sin barra del navegador ✓</span>
      </div>
    ),
}

/* ---------- Instalar: iPhone ---------- */
export const installIos: Demo = {
  id: 'instalar-iphone',
  title: 'Instalar en iPhone o iPad',
  desc: 'Con Safari: Compartir → Añadir a pantalla de inicio.',
  Icon: Smartphone,
  steps: [
    { caption: 'Abre IslaMercado en Safari y toca el botón Compartir (cuadrado con flecha).', tap: [50, 95.6] },
    { caption: 'Desliza hacia abajo y toca «Añadir a pantalla de inicio».', tap: [50, 88] },
    { caption: 'Toca «Añadir», arriba a la derecha.', tap: [89, 6.7] },
    { caption: '¡Listo! IslaMercado ya está en tu pantalla de inicio.', tap: [15.5, 40], dur: 3200 },
  ],
  render: (s) =>
    s === 3 ? (
      <HomeScreen withApp />
    ) : s === 2 ? (
      <div className="dm-col dm-ios-add dm-in-up">
        <StatusBar />
        <div className="dm-ios-head">
          <span>Cancelar</span>
          <b>Añadir a inicio</b>
          <span className="is-hl">Añadir</span>
        </div>
        <div className="dm-ios-addrow">
          <img src={ICON} alt="" />
          <div>
            <b>IslaMercado</b>
            <small>chainff17.github.io</small>
          </div>
        </div>
        <p className="dm-note">Se añadirá un ícono a tu pantalla de inicio para acceder rápido.</p>
      </div>
    ) : (
      <div className="dm-col">
        <StatusBar />
        <AppBar />
        <div className="dm-grid2">
          <Card i={0} />
          <Card i={1} />
          <Card i={2} />
          <Card i={3} />
        </div>
        <div className="dm-safari">
          <span className="dm-url-ios">
            <Lock size={8} /> chainff17.github.io
          </span>
          <div className="dm-safari-icons">
            <ChevronLeft size={12} />
            <Share size={12} className={s === 0 ? 'dm-glow' : ''} />
            <SquarePlus size={12} />
          </div>
        </div>
        {s === 1 && (
          <div className="dm-overlay dm-fade">
            <div className="dm-sheet dm-in-up">
              <div className="dm-sheet-head">
                <img src={ICON} alt="" /> IslaMercado
              </div>
              <span>Copiar</span>
              <span>Añadir a favoritos</span>
              <span>Añadir a la lista de lectura</span>
              <span className="is-hl">
                <SquarePlus size={10} /> Añadir a pantalla de inicio
              </span>
              <span>Imprimir</span>
            </div>
          </div>
        )}
      </div>
    ),
}

/* ---------- Instalar: ordenador ---------- */
export const installDesktop: Demo = {
  id: 'instalar-pc',
  title: 'Instalar en el ordenador',
  desc: 'Windows, Mac o Linux, con Chrome o Edge.',
  Icon: MonitorDown,
  frame: 'desktop',
  steps: [
    { caption: 'En Chrome o Edge, pulsa el ícono de instalar en la barra de direcciones (pantalla con flecha).', tap: [93.5, 10] },
    { caption: 'Pulsa «Instalar».', tap: [91.5, 32] },
    { caption: 'IslaMercado se abre en su propia ventana y queda un acceso directo en el escritorio y en la barra de tareas.', tap: [6, 9.5], dur: 3600 },
  ],
  render: (s) =>
    s < 2 ? (
      <div className="dm-browser">
        <div className="dm-tabs">
          <i />
          <i />
          <i />
          <span className="dm-tab">
            <img src={ICON} alt="" /> IslaMercado
          </span>
        </div>
        <div className="dm-addr">
          <span className="dm-addr-url">
            <Lock size={8} /> chainff17.github.io/islamercado
          </span>
          <MonitorDown size={12} className={s === 0 ? 'dm-glow' : ''} />
          <MoreVertical size={11} />
        </div>
        <div className="dm-desk-page">
          <AppBar />
          <div className="dm-grid4">
            <Card i={0} />
            <Card i={1} />
            <Card i={2} />
            <Card i={3} />
          </div>
        </div>
        {s === 1 && (
          <div className="dm-popover dm-in">
            <div className="dm-popover-h">
              <img src={ICON} alt="" />
              <div>
                <b>¿Instalar la aplicación?</b>
                <small>chainff17.github.io</small>
              </div>
            </div>
            <div className="dm-dialog-a">
              <span>Cancelar</span>
              <span className="is-hl">Instalar</span>
            </div>
          </div>
        )}
      </div>
    ) : (
      <div className="dm-desktop dm-fade">
        <span className="dm-desk-icon dm-pop">
          <img src={ICON} alt="" />
          <small>IslaMercado</small>
        </span>
        <div className="dm-appwin dm-in">
          <div className="dm-appwin-bar">
            <img src={ICON} alt="" /> IslaMercado
            <span className="dm-win-btns">
              <i />
              <i />
              <i />
            </span>
          </div>
          <AppBar />
          <div className="dm-grid4">
            <Card i={0} />
            <Card i={1} />
            <Card i={2} />
            <Card i={3} />
          </div>
        </div>
        <div className="dm-taskbar">
          <i />
          <i />
          <img src={ICON} alt="" className="dm-pop" />
          <i />
        </div>
      </div>
    ),
}

/* ---------- Buscar ---------- */
export const buscar: Demo = {
  id: 'buscar',
  title: 'Buscar y filtrar',
  desc: 'Encuentra lo que necesitas en tu provincia.',
  Icon: Search,
  link: { to: '/buscar', label: 'Ir a buscar' },
  steps: [
    { caption: 'Toca el buscador de arriba.', tap: [45, 15] },
    { caption: 'Escribe lo que buscas, por ejemplo «motorina», y pulsa Enter.', tap: [90, 15], dur: 3200 },
    { caption: 'Filtra por provincia, precio o estado.', tap: [15, 21] },
    { caption: 'Toca un anuncio para verlo.', tap: [50, 32] },
    { caption: 'Mira fotos, precio, provincia y la reputación del vendedor.', dur: 3200 },
  ],
  render: (s) =>
    s < 4 ? (
      <div className="dm-col">
        <StatusBar />
        <AppBar />
        <div className={`dm-search-box ${s >= 1 ? 'is-focus' : ''}`}>
          <Search size={10} />
          {s === 0 ? <span className="dm-ph">Busca productos…</span> : s === 1 ? <Typing text="motorina" /> : 'motorina'}
          <span className="dm-enter">↵</span>
        </div>
        {s < 2 ? (
          <div className="dm-grid2">
            <Card i={1} />
            <Card i={2} />
            <Card i={3} />
            <Card i={0} />
          </div>
        ) : (
          <>
            <div className="dm-chips dm-fade">
              <span className={s >= 3 ? 'is-on' : ''}>La Habana</span>
              <span>Precio</span>
              <span>Nuevo</span>
            </div>
            <div className="dm-list dm-fade" key={s}>
              <small className="dm-count">{s >= 3 ? '12 resultados en La Habana' : '48 resultados'}</small>
              <Card i={0} row hl={s === 3} />
              <Card i={0} row />
              {s < 3 && <Card i={0} row />}
            </div>
          </>
        )}
      </div>
    ) : (
      <div className="dm-col dm-in">
        <StatusBar />
        <AppBar back="Resultados" />
        <div className="dm-hero-img" style={{ background: PRODUCTS[0].c }}>
          <Bike size={44} strokeWidth={1.3} />
          <span className="dm-dots">
            <i className="is-on" />
            <i />
            <i />
          </span>
        </div>
        <div className="dm-detail">
          <b className="dm-price">1 450 USD</b>
          <span>Motorina eléctrica · Como nueva</span>
          <small className="dm-loc">
            <MapPin size={8} /> Plaza, La Habana
          </small>
          <div className="dm-seller">
            <span className="dm-avatar">AL</span>
            <span>
              Alex <ShieldCheck size={9} className="dm-ok" /> <small>★ 4.9 · 23 ventas</small>
            </span>
          </div>
          <Btn>Añadir al carrito</Btn>
        </div>
      </div>
    ),
}

/* ---------- Comprar ---------- */
export const comprar: Demo = {
  id: 'comprar',
  title: 'Comprar con el carrito',
  desc: 'Pide, paga como acuerden y recibe.',
  Icon: ShoppingBag,
  link: { to: '/carrito', label: 'Ver mi carrito' },
  steps: [
    { caption: 'En el anuncio, toca «Añadir al carrito».', tap: [50, 58] },
    { caption: 'El carrito se actualiza. Ábrelo.', tap: [81, 7.2] },
    { caption: 'Revisa tu pedido y toca «Finalizar compra».', tap: [50, 94] },
    { caption: 'Elige pago (Transfermóvil, Zelle, efectivo) y entrega, y confirma.', tap: [50, 94], dur: 3200 },
    { caption: '¡Pedido enviado! El vendedor lo acepta (o rechaza) y coordinan la entrega.', dur: 3200 },
    { caption: 'Cuando lo tengas en tus manos, toca «Confirmar que lo recibí». Si no, se cierra solo a los 7 días del envío.', tap: [50, 62], dur: 3800 },
  ],
  render: (s) => {
    if (s <= 1)
      return (
        <div className="dm-col">
          <StatusBar />
          <AppBar cart={s} back="Atrás" />
          <div className="dm-hero-img" style={{ background: PRODUCTS[1].c }}>
            <Smartphone size={44} strokeWidth={1.3} />
          </div>
          <div className="dm-detail">
            <b className="dm-price">420 USD</b>
            <span>iPhone 12 128 GB · Batería 89 %</span>
            <small className="dm-loc">
              <MapPin size={8} /> Santiago de Cuba
            </small>
            <Btn hl={s === 0} kind={s === 1 ? 'outline' : 'primary'}>
              {s === 1 ? (
                <>
                  <Check size={10} /> En el carrito
                </>
              ) : (
                'Añadir al carrito'
              )}
            </Btn>
          </div>
          {s === 1 && <div className="dm-toast dm-in-down">✓ Añadido al carrito</div>}
        </div>
      )
    if (s === 2)
      return (
        <div className="dm-col dm-in">
          <StatusBar />
          <AppBar cart={1} back="Mi carrito" />
          <div className="dm-list">
            <small className="dm-count">Vendedor: Yasmany · Santiago</small>
            <Card i={1} row />
            <div className="dm-sum">
              <span>Total</span>
              <b>420 USD</b>
            </div>
          </div>
          <Btn className="dm-bottom">Finalizar compra</Btn>
        </div>
      )
    if (s === 3)
      return (
        <div className="dm-col dm-in">
          <StatusBar />
          <AppBar back="Pedido" />
          <div className="dm-list">
            <small className="dm-count">Forma de pago</small>
            <span className="dm-radio is-on">
              <i /> Transfermóvil
            </span>
            <span className="dm-radio">
              <i /> Zelle
            </span>
            <span className="dm-radio">
              <i /> Efectivo al recibir
            </span>
            <Field label="Entrega" value="Calle 4 #12, Vista Alegre" typing />
          </div>
          <Btn className="dm-bottom">Confirmar pedido</Btn>
        </div>
      )
    if (s === 4)
      return (
        <div className="dm-col">
          <StatusBar />
          <Done title="¡Pedido enviado!" sub="Yasmany recibió tu pedido. Te avisaremos cuando lo acepte." />
        </div>
      )
    return (
      <div className="dm-col dm-in">
        <StatusBar />
        <AppBar back="Mis compras" />
        <div className="dm-list">
          <small className="dm-count">
            <span className="dm-pill-st">En camino</span> Pedido #A1B2C3D4
          </small>
          <Card i={1} row />
          <small className="dm-note">El vendedor lo marcó como enviado. Confirma cuando lo recibas.</small>
          <Btn hl>
            <Check size={10} /> Confirmar que lo recibí
          </Btn>
        </div>
      </div>
    )
  },
}

/* ---------- Mensajes ---------- */
export const mensajes: Demo = {
  id: 'mensajes',
  title: 'Hablar con el vendedor',
  desc: 'Mensajes internos o WhatsApp, con avisos al instante.',
  Icon: MessageCircle,
  link: { to: '/mensajes', label: 'Abrir mis mensajes' },
  steps: [
    { caption: 'En el anuncio, toca «Escribir al vendedor» (o el botón de WhatsApp).', tap: [50, 56] },
    { caption: 'Escribe tu pregunta y toca enviar.', tap: [92, 94.7], dur: 3200 },
    { caption: 'Tu mensaje le llega al instante al vendedor.' },
    { caption: 'Cuando responde, te llega un aviso aunque estés en otra página.', dur: 3400 },
  ],
  render: (s) =>
    s === 0 ? (
      <div className="dm-col">
        <StatusBar />
        <AppBar back="Atrás" />
        <div className="dm-hero-img" style={{ background: PRODUCTS[2].c }}>
          <Sofa size={44} strokeWidth={1.3} />
        </div>
        <div className="dm-detail">
          <b className="dm-price">180 USD</b>
          <span>Sofá 3 plazas</span>
          <Btn hl>
            <MessageCircle size={10} /> Escribir al vendedor
          </Btn>
          <Btn kind="wa">WhatsApp</Btn>
        </div>
      </div>
    ) : (
      <div className="dm-col dm-chat">
        <StatusBar />
        <div className="dm-chat-head">
          <ChevronLeft size={12} />
          <span className="dm-avatar">MR</span>
          <div>
            <b>Marta</b>
            <small>Sofá 3 plazas · 180 USD</small>
          </div>
        </div>
        <div className="dm-msgs">
          {s >= 2 && <span className="dm-msg is-me dm-in-up">¿Todavía está disponible?</span>}
          {s === 2 && (
            <span className="dm-msg dm-typing">
              <i />
              <i />
              <i />
            </span>
          )}
          {s >= 3 && <span className="dm-msg dm-in-up">¡Sí! Puedes pasar a verlo mañana por la tarde.</span>}
        </div>
        <div className="dm-compose">
          <span className="dm-input">{s === 1 ? <Typing text="¿Todavía está disponible?" /> : <span className="dm-ph">Escribe un mensaje…</span>}</span>
          <span className="dm-send">
            <Send size={10} />
          </span>
        </div>
        {s >= 3 && (
          <div className="dm-toast dm-toast-card dm-in-down">
            <MessageCircle size={11} />
            <span>
              <b>Mensaje nuevo</b>
              <small>¡Sí! Puedes pasar a verlo mañana…</small>
            </span>
          </div>
        )}
      </div>
    ),
}

/* ---------- Publicar ---------- */
export const publicar: Demo = {
  id: 'publicar',
  title: 'Publicar un anuncio',
  desc: 'Fotos, precio y listo. Las fotos se optimizan solas.',
  Icon: Camera,
  link: { to: '/publicar', label: 'Publicar ahora' },
  steps: [
    { caption: 'Toca el botón «+» o «Publicar anuncio».', tap: [91.4, 7.2] },
    { caption: 'Añade hasta 10 fotos. Se optimizan solas para gastar menos datos.', tap: [65, 18], dur: 3400 },
    { caption: 'Escribe título y precio, y elige categoría y provincia.', tap: [50, 94], dur: 3400 },
    { caption: '¡Publicado! Lo revisamos y ya lo ven compradores de toda Cuba.', dur: 3200 },
  ],
  render: (s) =>
    s === 0 ? (
      <div className="dm-col">
        <StatusBar />
        <AppBar />
        <div className="dm-grid2">
          <Card i={3} />
          <Card i={2} />
          <Card i={1} />
          <Card i={0} />
        </div>
      </div>
    ) : s <= 2 ? (
      <div className="dm-col dm-in">
        <StatusBar />
        <AppBar back="Nuevo anuncio" />
        <div className="dm-form">
          <div className="dm-photos">
            {s === 1 ? (
              <>
                <span className="dm-photo dm-pop" style={{ background: '#dbe8ef' }}>
                  <Tv size={14} />
                  <i className="dm-bar" />
                </span>
                <span className="dm-photo dm-pop d2" style={{ background: '#e6eef2' }}>
                  <Tv size={14} />
                  <i className="dm-bar" />
                </span>
                <span className="dm-photo dm-add">
                  <Camera size={12} /> Añadir
                </span>
              </>
            ) : (
              <>
                <span className="dm-photo" style={{ background: '#dbe8ef' }}>
                  <Tv size={14} />
                </span>
                <span className="dm-photo" style={{ background: '#e6eef2' }}>
                  <Tv size={14} />
                </span>
                <span className="dm-photo dm-add">
                  <Camera size={12} />
                </span>
              </>
            )}
          </div>
          {s === 1 && <small className="dm-hint dm-fade">Optimizando fotos… 4,2 MB → 310 KB</small>}
          <Field label="Título" value={s === 2 ? 'TV 43" Smart, con mando' : undefined} typing />
          <div className="dm-row2">
            <Field label="Precio" value={s === 2 ? '310 USD' : undefined} typing />
            <Field label="Provincia" value={s === 2 ? 'Matanzas' : undefined} />
          </div>
          <Field label="Categoría" value={s === 2 ? 'Electrónica' : undefined} />
        </div>
        <Btn className="dm-bottom">Publicar anuncio</Btn>
      </div>
    ) : (
      <div className="dm-col">
        <StatusBar />
        <Done title="¡Anuncio publicado!" sub="Ya aparece en Electrónica · Matanzas. Te avisamos cuando alguien pregunte." />
      </div>
    ),
}

/* ---------- Planes ---------- */
export const planes: Demo = {
  id: 'planes',
  title: 'Vender más con un plan',
  desc: 'Tus 3 primeros anuncios son gratis. Para vender más: elige un plan, paga y sube el comprobante.',
  Icon: Store,
  link: { to: '/planes', label: 'Ver planes' },
  steps: [
    { caption: 'En «Planes», elige el que más te conviene.', tap: [50, 31] },
    { caption: 'Paga por Transfermóvil o Zelle con los datos que aparecen, y toca «Subir comprobante».', tap: [50, 34], dur: 3400 },
    { caption: 'Sube la captura del pago y envíala.', tap: [50, 94] },
    { caption: 'Lo revisamos y tu plan se activa: más anuncios, destacados y «Subir».', dur: 3600 },
  ],
  render: (s) =>
    s === 0 ? (
      <div className="dm-col">
        <StatusBar />
        <AppBar back="Planes" />
        <div className="dm-plans">
          <div className="dm-plan">
            <b>Emprendedor</b>
            <span>5 USD/mes</span>
            <small>Hasta 5 anuncios</small>
          </div>
          <div className="dm-plan is-hl">
            <i className="dm-ribbon">Popular</i>
            <b>Negocio</b>
            <span>12 USD/mes</span>
            <small>Hasta 25 anuncios · Destacados</small>
          </div>
          <div className="dm-plan">
            <b>Tienda</b>
            <span>25 USD/mes</span>
            <small>Anuncios ilimitados</small>
          </div>
        </div>
      </div>
    ) : s <= 2 ? (
      <div className="dm-col dm-in">
        <StatusBar />
        <AppBar back="Plan Negocio" />
        <div className="dm-form">
          <div className="dm-pay">
            <b>Cómo pagar</b>
            <span>
              Transfermóvil: <code>9205 •••• 1234</code>
            </span>
            <span>
              Zelle: <code>pagos@…</code>
            </span>
            <small>Importe: 12 USD (4 320 CUP)</small>
          </div>
          {s === 1 ? (
            <Btn kind="outline" hl className="dm-mt">
              <Upload size={10} /> Subir comprobante
            </Btn>
          ) : (
            <div className="dm-receipt dm-pop">
              <Receipt size={16} />
              <span>
                captura-pago.jpg
                <i className="dm-bar" />
              </span>
            </div>
          )}
        </div>
        {s === 2 && <Btn className="dm-bottom">Enviar para revisión</Btn>}
      </div>
    ) : (
      <div className="dm-col">
        <StatusBar />
        <AppBar back="Mi plan" />
        <div className="dm-status-card">
          <b>Plan Negocio</b>
          <span className="dm-pills">
            <span className="dm-pill dm-pill-wait">En revisión…</span>
            <span className="dm-pill dm-pill-ok">✓ Activo hasta el 27 dic</span>
          </span>
          <small>Revisamos tu pago y te avisamos. ¡Ya puedes publicar!</small>
        </div>
      </div>
    ),
}

/* ---------- Avisos ---------- */
export const avisos: Demo = {
  id: 'avisos',
  title: 'Avisos y notificaciones',
  desc: 'Entérate al momento de mensajes, ventas, preguntas y alertas, aunque tengas IslaMercado cerrado.',
  Icon: Bell,
  link: { to: '/perfil', label: 'Activar avisos' },
  steps: [
    { caption: 'Toca la campana para ver lo pendiente.', tap: [73, 7.2] },
    { caption: 'Ahí están tus mensajes, ventas por confirmar y preguntas. Toca «Avisarme en este dispositivo».', tap: [50, 39.5], dur: 3400 },
    { caption: 'Permite las notificaciones.', tap: [75, 56] },
    { caption: 'Te avisamos al momento, aunque tengas IslaMercado en segundo plano.', dur: 3600 },
  ],
  render: (s) =>
    s < 3 ? (
      <div className="dm-col">
        <StatusBar />
        <AppBar bell={3} />
        <div className="dm-grid2">
          <Card i={0} />
          <Card i={1} />
          <Card i={2} />
          <Card i={3} />
        </div>
        {s >= 1 && (
          <div className="dm-menu dm-menu-notif dm-in" style={{ top: '16%', right: '4%', left: '10%' }}>
            <b>Notificaciones</b>
            <span>
              <MessageCircle size={10} /> Mensajes sin leer <i className="dm-count-pill">2</i>
            </span>
            <span>
              <Receipt size={10} /> Ventas por confirmar <i className="dm-count-pill">1</i>
            </span>
            <span className="is-muted">
              <HelpCircle size={10} /> Preguntas sin responder
            </span>
            <span className="dm-enable">
              <Bell size={10} /> Avisarme en este dispositivo
            </span>
          </div>
        )}
        {s === 2 && (
          <div className="dm-overlay dm-fade">
            <div className="dm-dialog dm-in">
              <Bell size={18} className="dm-dialog-bell" />
              <b>IslaMercado quiere enviarte notificaciones</b>
              <div className="dm-dialog-a">
                <span>Bloquear</span>
                <span className="is-hl">Permitir</span>
              </div>
            </div>
          </div>
        )}
      </div>
    ) : (
      <HomeScreen withApp>
        <div className="dm-sysnotif dm-in-down">
          <img src={ICON} alt="" />
          <span>
            <b>¡Tienes un pedido nuevo!</b>
            <small>Un comprador pidió TV 43" Smart · 310 USD</small>
          </span>
        </div>
      </HomeScreen>
    ),
}

/* ---------- Seguridad ---------- */
export const seguridad: Demo = {
  id: 'seguridad',
  title: 'Proteger tu cuenta',
  desc: 'Verificación en 2 pasos: nadie entra sin tu teléfono.',
  Icon: ShieldCheck,
  link: { to: '/perfil', label: 'Activar ahora' },
  steps: [
    { caption: 'En «Mi perfil», busca «Verificación en 2 pasos» y toca «Código de 6 dígitos».', tap: [50, 38] },
    { caption: 'Escanea el código QR con tu app de códigos o el gestor de contraseñas del teléfono.', tap: [50, 94], dur: 3200 },
    { caption: 'Escribe el código de 6 dígitos que te muestra la app.', tap: [50, 31], dur: 3200 },
    { caption: '¡Cuenta protegida! Aunque alguien sepa tu contraseña, no podrá entrar.', dur: 3400 },
  ],
  render: (s) =>
    s === 0 ? (
      <div className="dm-col">
        <StatusBar />
        <AppBar back="Mi perfil" />
        <div className="dm-form">
          <div className="dm-profile">
            <span className="dm-avatar dm-avatar-lg">
              <User size={14} />
            </span>
            <b>tu@correo.com</b>
          </div>
          <div className="dm-sec">
            <b>
              <ShieldCheck size={11} /> Verificación en 2 pasos
            </b>
            <small>Protege tu cuenta aunque descubran tu contraseña.</small>
            <span className="dm-opt is-hl">
              <KeyRound size={11} /> Código de 6 dígitos
            </span>
          </div>
        </div>
      </div>
    ) : s === 1 ? (
      <div className="dm-col dm-in">
        <StatusBar />
        <AppBar back="2 pasos" />
        <div className="dm-form dm-center">
          <div className="dm-qr">
            {QR_CELLS.map((on, n) => (
              <i key={n} className={on ? 'on' : ''} />
            ))}
            <span className="dm-scan" />
          </div>
          <small>Escanéalo con tu app de códigos</small>
        </div>
        <Btn className="dm-bottom">Ya lo escaneé</Btn>
      </div>
    ) : s === 2 ? (
      <div className="dm-col dm-in">
        <StatusBar />
        <AppBar back="2 pasos" />
        <div className="dm-form dm-center">
          <b>Escribe el código</b>
          <div className="dm-otp">
            {'482915'.split('').map((d, n) => (
              <span key={n} style={{ animationDelay: `${n * 260}ms` }}>
                {d}
              </span>
            ))}
          </div>
          <Btn className="dm-mt">Verificar</Btn>
        </div>
      </div>
    ) : (
      <div className="dm-col">
        <StatusBar />
        <Done Icon={ShieldCheck} title="¡Cuenta protegida!" sub="Al entrar te pediremos el código de tu app. Así nadie más puede usar tu cuenta." />
      </div>
    ),
}

/* ---------- Favoritos ---------- */
export const favoritos: Demo = {
  id: 'favoritos',
  title: 'Guardar favoritos',
  desc: 'Marca con ♥ lo que te gusta y vuelve después.',
  Icon: Heart,
  link: { to: '/favoritos', label: 'Ver favoritos' },
  steps: [
    { caption: 'Toca el corazón de un anuncio.', tap: [42, 15.5] },
    { caption: 'Queda guardado en «Favoritos» para verlo cuando quieras.', dur: 3000 },
  ],
  render: (s) => (
    <div className="dm-col">
      <StatusBar />
      <AppBar />
      <div className="dm-grid2">
        {[0, 1, 2, 3].map((n) => (
          <div key={n} className="dm-fav-wrap">
            <Card i={n} />
            <span className={`dm-heart ${n === 0 && s >= 1 ? 'is-on' : ''}`}>
              <Heart size={10} />
            </span>
          </div>
        ))}
      </div>
      {s >= 1 && <div className="dm-toast dm-toast-bottom dm-in-up">♥ Guardado en Favoritos</div>}
    </div>
  ),
}


/* ---------- Alertas de búsqueda ---------- */
export const alertas: Demo = {
  id: 'alertas',
  title: 'Alertas: «Avísame»',
  desc: '¿No encuentras lo que buscas? Te avisamos cuando alguien lo publique.',
  Icon: BellRing,
  link: { to: '/alertas', label: 'Mis alertas' },
  steps: [
    { caption: 'Busca lo que necesitas, por ejemplo «bicicleta».', tap: [45, 15] },
    { caption: 'Toca «Avísame» en los resultados.', tap: [76, 22] },
    { caption: 'Listo: la alerta queda guardada en «Mis alertas».', dur: 3000 },
    { caption: 'Cuando alguien publique una bicicleta, te llega un aviso al teléfono.', dur: 3600 },
  ],
  render: (s) =>
    s < 3 ? (
      <div className="dm-col">
        <StatusBar />
        <AppBar />
        <div className={`dm-search-box ${s >= 0 ? 'is-focus' : ''}`}>
          <Search size={10} />
          {s === 0 ? <Typing text="bicicleta" /> : 'bicicleta'}
          <span className="dm-enter">↵</span>
        </div>
        <div className="dm-row-between">
          <small className="dm-count">0 resultados</small>
          <Btn kind={s >= 2 ? 'outline' : 'primary'} hl={s === 1} className="dm-btn-sm">
            {s >= 2 ? (
              <>
                <BellRing size={9} /> Alerta creada
              </>
            ) : (
              <>
                <BellPlus size={9} /> Avísame
              </>
            )}
          </Btn>
        </div>
        <div className="dm-empty">
          <Search size={20} />
          <span>Aún no hay anuncios así.</span>
        </div>
        {s >= 2 && <div className="dm-toast dm-toast-bottom dm-in-up">✓ Te avisaremos cuando lo publiquen</div>}
      </div>
    ) : (
      <HomeScreen withApp>
        <div className="dm-sysnotif dm-in-down">
          <img src={ICON} alt="" />
          <span>
            <b>Nuevo anuncio para tu alerta</b>
            <small>Bicicleta de montaña — 90 USD · Holguín</small>
          </span>
        </div>
      </HomeScreen>
    ),
}

/* ---------- Vender más: compartir y subir ---------- */
export const venderMas: Demo = {
  id: 'vender-mas',
  title: 'Vende más rápido: compartir y subir',
  desc: 'Manda tu anuncio a tus grupos y vuelve a ponerlo arriba.',
  Icon: Share2,
  link: { to: '/mis-publicaciones', label: 'Mis anuncios' },
  steps: [
    { caption: 'En tu anuncio, toca WhatsApp, Telegram o Facebook para compartirlo en tus grupos.', tap: [22, 72], dur: 3400 },
    { caption: 'En «Mis anuncios», toca «Subir» para ponerlo otra vez el primero en «Más recientes».', tap: [80, 40], dur: 3400 },
    { caption: 'Puedes subir cada anuncio cada 72 h (48 h con Negocio, 24 h con Tienda).', dur: 3400 },
  ],
  render: (s) =>
    s === 0 ? (
      <div className="dm-col">
        <StatusBar />
        <AppBar back="Mi anuncio" />
        <div className="dm-hero-img" style={{ background: PRODUCTS[2].c }}>
          <Sofa size={40} strokeWidth={1.3} />
        </div>
        <div className="dm-detail">
          <b className="dm-price">180 USD</b>
          <span>Sofá 3 plazas · Holguín</span>
          <small className="dm-count">Comparte tu anuncio</small>
          <div className="dm-share">
            <span className="is-wa is-hl">WhatsApp</span>
            <span className="is-tg">Telegram</span>
            <span className="is-fb">Facebook</span>
          </div>
        </div>
      </div>
    ) : (
      <div className="dm-col dm-in">
        <StatusBar />
        <AppBar back="Mis anuncios" />
        <div className="dm-list">
          <div className="dm-row-between">
            <Card i={2} row />
            <Btn kind={s >= 2 ? 'outline' : 'primary'} hl={s === 1} className="dm-btn-sm">
              <ArrowUpCircle size={9} /> {s >= 2 ? 'Subir en 72 h' : 'Subir'}
            </Btn>
          </div>
          <Card i={3} row />
        </div>
        {s >= 2 && <div className="dm-toast dm-toast-bottom dm-in-up">↑ Tu anuncio volvió al principio</div>}
      </div>
    ),
}

/* ---------- Invitar ---------- */
export const invitar: Demo = {
  id: 'invitar',
  title: 'Invita a un vendedor y gana 1 mes',
  desc: 'Comparte tu enlace: cuando tu invitado active su plan, te regalamos 30 días.',
  Icon: Gift,
  link: { to: '/perfil', label: 'Mi enlace' },
  steps: [
    { caption: 'En «Mi perfil», copia tu enlace de invitación o mándalo por WhatsApp.', tap: [30, 58], dur: 3200 },
    { caption: 'Tu amigo se registra con ese enlace (o escribe tu número de usuario).', dur: 3200 },
    { caption: 'Cuando active su primer plan, te sumamos 30 días gratis al tuyo.', dur: 3400 },
  ],
  render: (s) =>
    s === 0 ? (
      <div className="dm-col">
        <StatusBar />
        <AppBar back="Mi perfil" />
        <div className="dm-list">
          <div className="dm-invite">
            <Gift size={16} />
            <b>Invita a un vendedor y gana 1 mes gratis</b>
          </div>
          <div className="dm-input">…/registro?invite=6412…</div>
          <div className="dm-share">
            <span className="is-wa is-hl">WhatsApp</span>
            <span className="is-tg">Telegram</span>
          </div>
        </div>
      </div>
    ) : s === 1 ? (
      <div className="dm-col dm-in">
        <StatusBar />
        <AppBar back="Crear cuenta" />
        <div className="dm-list">
          <div className="dm-invite is-ok">
            <Gift size={12} /> Te invitó un vendedor de IslaMercado
          </div>
          <Field label="Nombre de usuario" value="Mailen" typing />
          <Field label="Código de invitación" value="6412 6080 1150" />
          <Btn>Crear cuenta</Btn>
        </div>
      </div>
    ) : (
      <div className="dm-col">
        <StatusBar />
        <Done Icon={Gift} title="¡+30 días de plan!" sub="Mailen activó su plan. Te sumamos un mes gratis." />
      </div>
    ),
}

export const FEATURE_DEMOS: Demo[] = [buscar, alertas, favoritos, comprar, mensajes, publicar, venderMas, planes, invitar, avisos, seguridad]
export const INSTALL_DEMOS = { android: installAndroid, ios: installIos, desktop: installDesktop }
