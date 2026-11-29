import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Configuración PÚBLICA del proyecto Supabase de islamercado ("IslaMercado", ref qkyffagepdpkfwodjwzc).
 *
 * La clave `anon` está pensada para usarse en el navegador: viaja dentro del JavaScript
 * publicado en cualquier caso, y la seguridad de los datos la garantizan las políticas RLS
 * de cada tabla. Se deja aquí como valor por defecto para que la compilación de GitHub Pages
 * (que no tiene acceso al `.env`, porque no se versiona) funcione igual que en local.
 *
 * ⚠️ NUNCA pongas aquí la clave `service_role` ni una `sb_secret_…`.
 *
 * Para usar otro proyecto, define VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY en `.env`
 * o como variables del repositorio en GitHub (Settings → Secrets and variables → Actions → Variables).
 */
const PUBLIC_SUPABASE_URL = 'https://qkyffagepdpkfwodjwzc.supabase.co'
const PUBLIC_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFreWZmYWdlcGRwa2Z3b2Rqd3pjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MDY2MzAsImV4cCI6MjExMTM4MjYzMH0.sSyVqq6MUmQAINoI6M4nKA3yjdA40_Jo_hwNkyw9lT4'

/** Ignora valores vacíos o plantillas sin completar de .env.example */
function pick(value: string | undefined, fallback: string): string {
  const v = (value ?? '').trim()
  return v && !v.includes('REPLACE_WITH') ? v : fallback
}

const url = pick(import.meta.env.VITE_SUPABASE_URL, PUBLIC_SUPABASE_URL)
const anonKey = pick(import.meta.env.VITE_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_ANON_KEY)

/**
 * Hash con el que se abrió la página, capturado ANTES de crear el cliente: los enlaces de
 * los correos (confirmar cuenta, recuperar contraseña) llegan como #access_token=…&type=…
 * o #error=…, y con HashRouter hay que redirigir a una ruta válida después de procesarlos.
 */
export const INITIAL_URL_HASH = typeof window !== 'undefined' ? window.location.hash : ''

export const supabase: SupabaseClient = createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
