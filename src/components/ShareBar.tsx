import { useState } from 'react'
import { Check, Copy, Send, Share2 } from 'lucide-react'
import type { Listing } from '../lib/types'
import { copyText, listingUrl, shareText } from '../lib/share'

type L = Pick<Listing, 'id' | 'title' | 'price_usd' | 'currency' | 'price_period' | 'province'>

/** Compartir un anuncio: WhatsApp, Telegram, Facebook, copiar enlace y menú del teléfono */
export default function ShareBar({ listing, mine = false }: { listing: L; mine?: boolean }) {
  const [copied, setCopied] = useState(false)
  const url = listingUrl(listing.id)
  const text = shareText(listing)
  const enc = encodeURIComponent
  const canNative = typeof navigator !== 'undefined' && !!navigator.share

  async function copy() {
    if (await copyText(url)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    }
  }

  async function native() {
    try {
      await navigator.share({ title: listing.title, text, url })
    } catch {
      /* cancelado */
    }
  }

  return (
    <div className="panel share-bar" data-tour="share">
      <h3 className="panel-title"><Share2 size={16} /> {mine ? 'Comparte tu anuncio' : 'Compartir'}</h3>
      {mine && <p className="muted small">Mándalo a tus grupos de WhatsApp, Telegram o Facebook: más gente lo verá.</p>}
      <div className="share-btns">
        <a className="share-btn sh-wa" href={`https://wa.me/?text=${enc(`${text} ${url}`)}`} target="_blank" rel="noreferrer" aria-label="Compartir por WhatsApp">
          <WhatsIcon /> WhatsApp
        </a>
        <a className="share-btn sh-tg" href={`https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`} target="_blank" rel="noreferrer" aria-label="Compartir por Telegram">
          <Send size={16} /> Telegram
        </a>
        <a className="share-btn sh-fb" href={`https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`} target="_blank" rel="noreferrer" aria-label="Compartir en Facebook">
          <FbIcon /> Facebook
        </a>
        <button type="button" className="share-btn sh-copy" onClick={copy}>
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copiado' : 'Copiar enlace'}
        </button>
        {canNative && (
          <button type="button" className="share-btn sh-more" onClick={native}>
            <Share2 size={16} /> Más…
          </button>
        )}
      </div>
    </div>
  )
}

function WhatsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  )
}

function FbIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.4a22 22 0 0 0-2.5-.1c-2.4 0-4.1 1.5-4.1 4.2v2.3H7.5V14h2.7v8h3.3Z" />
    </svg>
  )
}
