import { useState } from 'react'
import { Check, Copy, Hash } from 'lucide-react'
import { formatUserNumber } from '../lib/format'

/** Muestra el número de usuario (12 dígitos) con botón para copiarlo. */
export default function UserNumber({ value, compact = false }: { value: string | null | undefined; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  if (!value) return null

  async function copy() {
    try {
      await navigator.clipboard.writeText(value!)
    } catch {
      // Navegadores sin portapapeles: seleccionar a mano
      const ta = document.createElement('textarea')
      ta.value = value!
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <span className={`user-number ${compact ? 'is-compact' : ''}`}>
      <Hash size={14} strokeWidth={2} aria-hidden="true" />
      <span className="un-label">Nº de usuario</span>
      <span className="un-value">{formatUserNumber(value)}</span>
      <button type="button" className="un-copy" onClick={copy} aria-label={copied ? 'Número copiado' : 'Copiar número de usuario'} title="Copiar">
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
      <span className="sr-only" aria-live="polite">{copied ? 'Copiado' : ''}</span>
    </span>
  )
}
