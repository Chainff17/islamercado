import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Content-Security-Policy solo en el build de producción (en desarrollo Vite necesita
 * scripts en línea para el refresco en caliente). Bloquea scripts de terceros inyectados
 * (XSS), limita las conexiones a Supabase y prohíbe <object>/<iframe>.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-src https://challenges.cloudflare.com",
].join('; ')

function securityHeaders(): Plugin {
  return {
    name: 'islamercado-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta name="referrer"',
        `<meta http-equiv="Content-Security-Policy" content="${CSP}" />\n    <meta name="referrer"`,
      )
    },
  }
}

// Rutas limpias (sin #) para que Google indexe cada anuncio: la web vive en
// https://chainff17.github.io/islamercado/. Con un dominio propio, compilar con VITE_BASE=/
const BASE = process.env.VITE_BASE || '/islamercado/'

export default defineConfig({
  plugins: [react(), securityHeaders()],
  base: BASE,
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Librerías aparte: cambian poco, así que el navegador las conserva entre actualizaciones de la web
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'react'
          if (id.includes('@supabase')) return 'supabase'
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    // Permite hosts de preview (e2b, túneles) además de localhost
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
})
