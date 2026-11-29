import { useEffect, useReducer } from 'react'

/**
 * Estado compartido de instalación de la app (PWA).
 * Chrome/Edge/Android disparan `beforeinstallprompt` una sola vez y muy pronto,
 * así que lo capturamos al cargar el módulo (se importa desde main.tsx) y lo
 * compartimos con el banner, la guía y la página de ayuda.
 */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type Platform = 'android' | 'ios' | 'desktop'

let deferred: BeforeInstallPromptEvent | null = null
let installedNow = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installedNow = true
    emit()
  })
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function detectPlatform(): Platform {
  if (typeof navigator === 'undefined') return 'desktop'
  const ua = navigator.userAgent
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/android/i.test(ua)) return 'android'
  return 'desktop'
}

/** Abre el diálogo nativo de instalación. Devuelve true si el usuario aceptó. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  const ev = deferred
  await ev.prompt()
  const { outcome } = await ev.userChoice
  deferred = null
  emit()
  return outcome === 'accepted'
}

export function useInstall() {
  const [, force] = useReducer((x: number) => x + 1, 0)
  useEffect(() => {
    listeners.add(force)
    return () => {
      listeners.delete(force)
    }
  }, [])
  return {
    /** El navegador permite instalar con un botón (Chrome, Edge, Android). */
    canPrompt: !!deferred,
    /** Ya se está usando como app instalada. */
    installed: installedNow || isStandalone(),
    platform: detectPlatform(),
    install: promptInstall,
  }
}
