import { useEffect, useState } from 'react'
import { Check, Copy, Gift, Send } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { copyText, siteBase } from '../lib/share'

/**
 * «Invita a un vendedor»: el enlace lleva el número de usuario de quien invita. Cuando la persona
 * invitada activa su primer plan pagado, quien invitó recibe 1 mes gratis (se suma a su plan actual
 * o, si no tiene, se le activa el plan Emprendedor 30 días). Lo hace la base de datos (reward_referrer).
 */
export default function InviteCard({ userNumber }: { userNumber?: string | null }) {
  const [stats, setStats] = useState<{ invited: number; rewarded: number } | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    supabase.rpc('my_referrals').then(({ data }) => data && setStats(data as { invited: number; rewarded: number }))
  }, [])

  if (!userNumber) return null
  const link = `${siteBase()}#/registro?invite=${userNumber}&ref=invitacion`
  const msg = `Vende en IslaMercado, el mercado de Cuba en internet. Crea tu cuenta con mi enlace: ${link}`

  async function copy() {
    if (await copyText(link)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    }
  }

  return (
    <div className="card invite-card" data-tour="invite">
      <div className="invite-head">
        <span className="invite-ico"><Gift size={22} /></span>
        <div>
          <h3 className="card-h">Invita a un vendedor y gana 1 mes gratis</h3>
          <p className="muted small">
            Comparte tu enlace. Cuando la persona que invitaste active su primer plan, te regalamos <strong>30 días</strong> de plan
            (se suman al tuyo; si no tienes plan, te activamos Emprendedor un mes).
          </p>
        </div>
      </div>
      <div className="invite-link">
        <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Tu enlace de invitación" />
        <button type="button" className="btn btn-light btn-sm" onClick={copy}>
          {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <div className="share-btns">
        <a className="share-btn sh-wa" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">WhatsApp</a>
        <a className="share-btn sh-tg" href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Vende en IslaMercado, el mercado de Cuba en internet. Crea tu cuenta con mi enlace:')}`} target="_blank" rel="noreferrer">
          <Send size={15} /> Telegram
        </a>
      </div>
      <p className="muted small invite-stats">
        También pueden escribir tu número de usuario como «código de invitación» al registrarse.
        {stats && ` Has invitado a ${stats.invited} persona${stats.invited === 1 ? '' : 's'} · ${stats.rewarded} mes${stats.rewarded === 1 ? '' : 'es'} gratis ganado${stats.rewarded === 1 ? '' : 's'}.`}
      </p>
    </div>
  )
}
