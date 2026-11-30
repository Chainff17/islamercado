import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { Routes, Route, useLocation, Link } from 'react-router-dom'
import { Mail, TreePalm } from 'lucide-react'
import { CONTACT_EMAIL, mailto } from './lib/site'
import Header from './components/Header'
import Home from './pages/Home'
import LiveNotifications from './components/LiveNotifications'
import InstallPrompt from './components/InstallPrompt'
import Tour from './components/Tour'
import { LoadingBlock } from './components/Pagination'
import { AuthLinkHandler, GlobalNotices } from './components/Security'
import PlanExpiryNotice from './components/PlanExpiry'
import { CubanFlag, DichoDelDia, TileStrip } from './components/Cubania'
import { trackPage } from './lib/track'

/**
 * Cada página se descarga solo cuando se visita (la portada va incluida): la primera carga gasta
 * muchos menos datos. Si tras una actualización de la web falta un archivo antiguo, se recarga
 * la página una vez para traer la versión nueva.
 */
function page<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((err) => {
      const key = 'im_chunk_reload'
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1')
        window.location.reload()
        return new Promise<{ default: T }>(() => {})
      }
      throw err
    }),
  )
}

const Browse = page(() => import('./pages/Browse'))
const ListingDetail = page(() => import('./pages/ListingDetail'))
const SellerProfile = page(() => import('./pages/SellerProfile'))
const Messages = page(() => import('./pages/Messages'))
const Favorites = page(() => import('./pages/Favorites'))
const NewListing = page(() => import('./pages/NewListing'))
const Login = page(() => import('./pages/Login'))
const Register = page(() => import('./pages/Register'))
const Profile = page(() => import('./pages/Profile'))
const NotFound = page(() => import('./pages/NotFound'))
const Cart = page(() => import('./pages/Cart'))
const Checkout = page(() => import('./pages/Checkout'))
const Orders = page(() => import('./pages/Orders'))
const MyListings = page(() => import('./pages/MyListings'))
const Categories = page(() => import('./pages/Categories'))
const Plans = page(() => import('./pages/Plans'))
const SafetyPage = page(() => import('./pages/Safety'))
const Terms = page(() => import('./pages/Legal').then((m) => ({ default: m.Terms })))
const Privacy = page(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })))
const RecoverPassword = page(() => import('./pages/RecoverPassword'))
const ResetPassword = page(() => import('./pages/RecoverPassword').then((m) => ({ default: m.ResetPassword })))
// El mapa (Leaflet), el panel de administración y las guías animadas pesan más: igual, bajo demanda.
const MapPage = page(() => import('./pages/MapPage'))
const Admin = page(() => import('./pages/Admin'))
const Help = page(() => import('./pages/Help'))
const SearchAlerts = page(() => import('./pages/SearchAlerts'))

// La app cargó bien: se permite otra recarga automática en el futuro
window.setTimeout(() => sessionStorage.removeItem('im_chunk_reload'), 10_000)

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

/** Estadísticas anónimas de visitas (ver lib/track.ts) */
function VisitTracker() {
  const { pathname } = useLocation()
  useEffect(() => {
    const t = window.setTimeout(() => trackPage(pathname), 800)
    return () => window.clearTimeout(t)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <div className="app-shell">
      <ScrollToTop />
      <VisitTracker />
      <AuthLinkHandler />
      <Header />
      <LiveNotifications />
      <InstallPrompt />
      <Tour />
      <main className="main-content container">
        <GlobalNotices />
        <PlanExpiryNotice />
        <Suspense fallback={<LoadingBlock />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/buscar" element={<Browse />} />
            <Route path="/categorias" element={<Categories />} />
            <Route path="/categoria/:slug" element={<Browse />} />
            <Route path="/mapa" element={<MapPage />} />
            <Route path="/publicacion/:id" element={<ListingDetail />} />
            <Route path="/vendedor/:id" element={<SellerProfile />} />
            <Route path="/mensajes" element={<Messages />} />
            <Route path="/mensajes/:listingId" element={<Messages />} />
            <Route path="/favoritos" element={<Favorites />} />
            <Route path="/alertas" element={<SearchAlerts />} />
            <Route path="/publicar" element={<NewListing />} />
            <Route path="/editar/:id" element={<NewListing />} />
            <Route path="/carrito" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/mis-compras" element={<Orders mode="compras" />} />
            <Route path="/mis-ventas" element={<Orders mode="ventas" />} />
            <Route path="/mis-publicaciones" element={<MyListings />} />
            <Route path="/entrar" element={<Login />} />
            <Route path="/registro" element={<Register />} />
            <Route path="/recuperar" element={<RecoverPassword />} />
            <Route path="/restablecer" element={<ResetPassword />} />
            <Route path="/perfil" element={<Profile />} />
            <Route path="/planes" element={<Plans />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/seguridad" element={<SafetyPage />} />
            <Route path="/ayuda" element={<Help />} />
            <Route path="/terminos" element={<Terms />} />
            <Route path="/privacidad" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <footer className="site-footer">
        <TileStrip className="footer-tiles" />
        <div className="container footer-grid">
          <div className="footer-brand">
            <Link to="/" className="logo logo-sm">
              <span className="logo-mark">
                <TreePalm size={18} strokeWidth={1.8} />
              </span>
              <span className="logo-text">
                IslaMercado<span className="logo-dot">.</span>
              </span>
            </Link>
            <p>Compra y vende con la gente de aquí. De Pinar del Río a Guantánamo, todo en un solo lugar.</p>
            <DichoDelDia />
            <a className="footer-mail" href={mailto('Consulta sobre IslaMercado')}>
              <Mail size={15} strokeWidth={1.8} /> {CONTACT_EMAIL}
            </a>
          </div>
          <nav>
            <strong>Comprar</strong>
            <Link to="/buscar">Anuncios recientes</Link>
            <Link to="/categorias">Categorías</Link>
            <Link to="/mapa">Mapa</Link>
            <Link to="/buscar?cubano=1">Hecho en Cuba</Link>
          </nav>
          <nav>
            <strong>Vender</strong>
            <Link to="/planes">Planes para vendedores</Link>
            <Link to="/publicar">Publicar anuncio</Link>
            <Link to="/mis-publicaciones">Mis anuncios</Link>
            <Link to="/mis-ventas">Mis ventas</Link>
          </nav>
          <nav>
            <strong>Seguridad</strong>
            <Link to="/seguridad">Compra seguro</Link>
            <Link to="/perfil">Verificación en 2 pasos</Link>
            <Link to="/recuperar">Recuperar contraseña</Link>
            <Link to="/terminos">Términos y condiciones</Link>
            <Link to="/privacidad">Privacidad</Link>
          </nav>
          <nav>
            <strong>Mi cuenta</strong>
            <Link to="/perfil">Perfil</Link>
            <Link to="/mis-compras">Mis compras</Link>
            <Link to="/mensajes">Mensajes</Link>
            <Link to="/favoritos">Favoritos</Link>
            <Link to="/ayuda">Cómo funciona</Link>
            <Link to="/ayuda?tema=instalar">Instalar la app</Link>
          </nav>
        </div>
        <div className="container footer-bottom">
          <span>
            © {new Date().getFullYear()} IslaMercado · Hecho con cariño en Cuba <CubanFlag size={16} /> · <Link to="/terminos">Términos</Link> ·{' '}
            <Link to="/privacidad">Privacidad</Link>
          </span>
          <span>Pagos: Transfermóvil · Zelle · efectivo CUP, USD o MLC</span>
        </div>
      </footer>
    </div>
  )
}
