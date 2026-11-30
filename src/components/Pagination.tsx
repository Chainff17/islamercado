import { useState, type ReactNode } from 'react'
import { Inbox } from 'lucide-react'

export function LoadingBlock({ message = 'Un momentico…' }: { message?: string }) {
  return (
    <div className="state-block loading-block">
      <div className="spinner" />
      <p>{message}</p>
    </div>
  )
}

export function EmptyState({
  title,
  message,
  action,
  art = false,
}: {
  title: string
  message?: string
  action?: ReactNode
  /** Muestra el tocororo ilustrado en lugar del icono (páginas vacías «de verdad»). */
  art?: boolean
}) {
  return (
    <div className={`state-block empty-state ${art ? 'has-art' : ''}`}>
      {art ? (
        <img className="empty-art" src={`${import.meta.env.BASE_URL}tocororo.webp`} alt="" width={120} height={142} loading="lazy" />
      ) : (
        <div className="empty-icon"><Inbox size={30} strokeWidth={1.4} /></div>
      )}
      <h3>{title}</h3>
      {message && <p>{message}</p>}
      {action}
    </div>
  )
}

export function Alert({
  kind = 'error',
  children,
}: {
  kind?: 'error' | 'success' | 'info'
  children: ReactNode
}) {
  return <div className={`alert alert-${kind}`}>{children}</div>
}

/** Hook para evitar renderizados previos al montaje (evita warnings de React Router). */
export function useMounted() {
  const [mounted, setMounted] = useState(true)
  if (!mounted) {
    setMounted(true)
  }
  return mounted
}
