import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/fraunces/wght.css'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource-variable/dm-sans/wght.css'
// Captura temprana del evento de instalación (PWA) antes de que monte la app
import './lib/install'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AuthProvider } from './context/AuthContext'
import { CartProvider } from './context/CartContext'
import { FavoritesProvider } from './context/FavoritesContext'
import { PrefsProvider } from './context/PrefsContext'
import { SellerProvider } from './context/SellerContext'
import './styles.css'

// Ya no hay cierre de sesión por inactividad: se borra la marca de tiempo antigua
try {
  localStorage.removeItem('im_last_activity')
} catch {
  /* modo privado */
}

// HashRouter: las rutas profundas funcionan en GitHub Pages (subruta /islamercado/)
// sin depender de redirecciones 404 del servidor.
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <HashRouter>
        <PrefsProvider>
          <AuthProvider>
            <SellerProvider>
              <FavoritesProvider>
                <CartProvider>
                  <App />
                </CartProvider>
              </FavoritesProvider>
            </SellerProvider>
          </AuthProvider>
        </PrefsProvider>
      </HashRouter>
    </ErrorBoundary>
  </React.StrictMode>,
)

// App instalable (PWA): el service worker guarda la app y las fotos para cargar rápido y gastar menos datos.
// Solo en producción (en desarrollo rompería la recarga en caliente).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
}
