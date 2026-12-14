import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { LISTING_SELECT, type Category, type Listing } from '../lib/types'
import { uploadImage, storageUrl } from '../lib/images'
import { LoadingBlock, EmptyState, Alert } from '../components/Pagination'
import { useAuth } from '../context/AuthContext'
import { CURRENCIES, PERIODS, PROVINCES } from '../lib/cuba'
import { ImagePlus, Leaf, Tag, Truck, Handshake, X, Sparkles, Hourglass, Lock, Repeat } from 'lucide-react'
import AttributeFields from '../components/AttributeFields'
import { cleanAttributes, fieldsFor, PERMUTA_CATEGORIES, type AttrValue } from '../lib/attributes'
import { useSeller } from '../context/SellerContext'
import { planPerks } from '../lib/plans'
import { PriceHint, usePriceSuggestion } from '../components/PriceHint'

const EMPTY = {
  title: '',
  category_id: '',
  price_usd: '',
  original_price: '',
  currency: 'USD',
  stock: '1',
  condition: 'usado',
  province: 'La Habana',
  city: '',
  phone: '',
  negotiable: false,
  free_shipping: false,
  made_in_cuba: false,
  permuta: false,
  price_period: '',
  description: '',
}

export default function NewListing() {
  const { id: editId } = useParams<{ id: string }>()
  const { user, profile, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const { canSell, limitsPlan: plan, onFreePlan, plans, isAdmin, status: sellerStatus, loading: sellerLoading, refresh: refreshSeller } = useSeller()
  /** Fotos permitidas según el plan (el administrador no tiene límite de plan) */
  const maxPhotos = isAdmin ? 12 : plan?.max_photos ?? 4
  const atListingLimit =
    !editId && !isAdmin && !!plan?.max_listings && (sellerStatus?.active_listings ?? 0) >= plan.max_listings

  const [categories, setCategories] = useState<Category[]>([])
  const [images, setImages] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loadingEdit, setLoadingEdit] = useState(!!editId)
  const [form, setForm] = useState(EMPTY)
  const [attrs, setAttrs] = useState<Record<string, AttrValue>>({})

  useEffect(() => {
    supabase.from('categories').select('id, slug, name, icon').order('id').then(({ data }) => setCategories(data ?? []))
  }, [])

  useEffect(() => {
    if (!editId && profile?.phone) setForm((f) => ({ ...f, phone: f.phone || profile.phone || '' }))
  }, [profile, editId])

  useEffect(() => {
    if (!editId) {
      setForm(EMPTY)
      setAttrs({})
      setImages([])
      setLoadingEdit(false)
      return
    }
    setLoadingEdit(true)
    supabase
      .from('listings')
      .select(LISTING_SELECT)
      .eq('id', editId)
      .maybeSingle()
      .then(({ data }) => {
        const l = data as Listing | null
        if (l) {
          setForm({
            title: l.title,
            category_id: String(l.category_id),
            price_usd: String(l.price_usd),
            original_price: l.original_price ? String(l.original_price) : '',
            currency: l.currency || 'USD',
            stock: String(l.stock ?? 1),
            condition: l.condition === 'like-new' ? 'como_nuevo' : l.condition,
            province: l.province,
            city: l.city ?? '',
            phone: l.phone ?? '',
            negotiable: l.negotiable,
            free_shipping: l.free_shipping,
            made_in_cuba: l.made_in_cuba ?? false,
            permuta: l.permuta ?? false,
            price_period: l.price_period ?? '',
            description: l.description ?? '',
          })
          setImages(l.images ?? [])
          setAttrs(l.attributes ?? {})
        }
        setLoadingEdit(false)
      })
  }, [editId])

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function onPickImages(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (!user || files.length === 0) return
    const room = maxPhotos - images.length
    if (room <= 0) return setError(`Tu plan permite ${maxPhotos} fotos por anuncio.`)
    setUploading(true)
    setError('')
    const uploaded: string[] = []
    const batch = files.slice(0, room)
    for (const [i, file] of batch.entries()) {
      setUploadMsg(batch.length > 1 ? `Optimizando y subiendo ${i + 1} de ${batch.length}…` : 'Optimizando y subiendo…')
      try {
        uploaded.push(await uploadImage(file, user.id))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error al subir la imagen')
        break
      }
    }
    setUploadMsg('')
    setImages((prev) => [...prev, ...uploaded])
    setUploading(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  const catSlug = categories.find((c) => String(c.id) === form.category_id)?.slug
  const catFields = fieldsFor(catSlug)
  const priceHint = usePriceSuggestion({
    category: form.category_id ? Number(form.category_id) : null,
    title: form.title,
    currency: form.currency,
    period: form.price_period,
    exclude: editId ?? null,
  })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setError('')
    const title = form.title.trim()
    if (title.length < 5 || title.length > 120) return setError('El título debe tener entre 5 y 120 caracteres.')
    if (!form.category_id) return setError('Selecciona una categoría.')
    const price = Number(form.price_usd)
    if (!form.price_usd || isNaN(price) || price < 0) return setError('Ingresa un precio válido.')
    const original = form.original_price ? Number(form.original_price) : null
    if (original !== null && (isNaN(original) || original <= price)) return setError('El precio anterior debe ser mayor que el precio actual.')
    const stock = Math.max(0, Math.floor(Number(form.stock) || 0))
    if (stock < 1) return setError('El stock debe ser al menos 1.')
    if (images.length > maxPhotos) return setError(`Tu plan permite ${maxPhotos} fotos por anuncio. Quita ${images.length - maxPhotos}.`)

    const payload = {
      category_id: Number(form.category_id),
      title,
      description: form.description.trim(),
      price_usd: price,
      original_price: original,
      currency: form.currency,
      stock,
      negotiable: form.negotiable,
      free_shipping: form.free_shipping,
      made_in_cuba: form.made_in_cuba,
      permuta: form.permuta,
      attributes: cleanAttributes(catSlug, attrs),
      price_period: form.price_period || null,
      condition: form.condition,
      province: form.province,
      city: form.city.trim() || null,
      images,
      phone: form.phone.trim() || null,
    }

    setSaving(true)
    const res = editId
      ? await supabase.from('listings').update(payload).eq('id', editId).select('id').single()
      : await supabase.from('listings').insert({ ...payload, seller_id: user.id, status: 'active' }).select('id').single()
    setSaving(false)
    if (res.error) return setError(res.error.message)
    refreshSeller()
    navigate(`/publicacion/${res.data.id}`)
  }

  if (authLoading || loadingEdit || (user && sellerLoading)) return <LoadingBlock />
  if (!user)
    return (
      <EmptyState
        title="Inicia sesión para vender"
        message="Necesitas una cuenta para publicar un artículo en Isla Mercado."
        action={<Link to="/entrar" className="btn btn-primary">Entrar</Link>}
      />
    )

  if (!editId && !canSell) {
    const pending = sellerStatus?.pending
    return (
      <div className="page new-listing">
        <div className="panel plan-gate">
          <span className="plan-gate-icon">{pending ? <Hourglass size={26} /> : <Lock size={26} />}</span>
          <h1>{pending ? 'Tu plan está en revisión' : 'Elige un plan para empezar a vender'}</h1>
          <p className="muted">
            {pending
              ? 'Recibimos tu pago. En cuanto el administrador lo apruebe podrás publicar tus anuncios.'
              : 'En IslaMercado los vendedores tienen un plan mensual. Así mantenemos el sitio limpio de spam y con vendedores serios.'}
          </p>
          {!pending && (
            <div className="plan-gate-grid">
              {plans
                .filter((p) => p.active && Number(p.price_usd) > 0)
                .map((p) => (
                  <Link key={p.id} to={`/planes?plan=${p.id}`} className={`plan-mini ${p.highlight ? 'is-highlight' : ''}`}>
                    <strong>{p.name}</strong>
                    <span className="plan-mini-price">
                      {p.price_usd} <small>USD/mes</small>
                    </span>
                    <span className="muted small">{planPerks(p).slice(0, 2).join(' · ')}</span>
                  </Link>
                ))}
            </div>
          )}
          <Link to="/planes" className="btn btn-primary btn-lg">
            <Sparkles size={18} /> {pending ? 'Ver mi solicitud' : 'Ver planes y precios'}
          </Link>
        </div>
      </div>
    )
  }

  if (!editId && sellerStatus && sellerStatus.has_phone === false) {
    return (
      <div className="page new-listing">
        <div className="panel plan-gate">
          <span className="plan-gate-icon">
            <Lock size={26} />
          </span>
          <h1>Añade tu teléfono para vender</h1>
          <p className="muted">
            Para evitar estafas, todos los vendedores de IslaMercado deben tener un teléfono o WhatsApp de contacto. Así
            los compradores pueden comprobar con quién tratan.
          </p>
          <Link to="/perfil" className="btn btn-primary btn-lg">
            Ir a Mi perfil
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="page new-listing">
      <div className="page-head">
        <h1 className="page-title"><Tag size={24} strokeWidth={1.6} className="title-icon" /> {editId ? 'Editar anuncio' : 'Publicar anuncio'}</h1>
        <p className="page-sub">
          {isAdmin
            ? 'Publicas como administrador. Buenas fotos y una descripción clara venden más rápido.'
            : plan
              ? `${onFreePlan ? `Plan gratis ${plan.name}` : `Plan ${plan.name}`}: ${sellerStatus?.active_listings ?? 0} de ${plan.max_listings ?? '∞'} anuncios activos · hasta ${maxPhotos} fotos.`
              : 'Buenas fotos y una descripción clara venden más rápido.'}
        </p>
      </div>
      {!isAdmin && sellerStatus && sellerStatus.trusted === false && (
        <Alert kind="info">
          <strong>Revisión antes de publicar:</strong> como vendedor nuevo, tus anuncios los revisa el equipo antes de
          mostrarse (normalmente en pocas horas). Los vendedores verificados publican al instante.
          {sellerStatus.is_new ? ' Durante tu primera semana puedes publicar hasta 3 anuncios al día.' : ''}
        </Alert>
      )}
      {atListingLimit && (
        <Alert kind="info">
          Ya tienes {sellerStatus?.active_listings} anuncios activos, el máximo de tu plan {onFreePlan ? `gratis ${plan?.name}` : plan?.name}.{' '}
          <Link to="/mis-publicaciones">Pausa alguno</Link> o <Link to="/planes">{onFreePlan ? 'elige un plan de pago' : 'mejora tu plan'}</Link> para publicar más.
        </Alert>
      )}

      <form className="form panel form-wide" onSubmit={onSubmit}>
        <label className="field">
          <span>Título *</span>
          <input type="text" value={form.title} maxLength={120} onChange={(e) => update('title', e.target.value)} placeholder='Ej: Smart TV Samsung 43" 4K con control' required />
          <small className="muted">{form.title.length}/120 · Incluye marca, modelo y características</small>
        </label>

        <div className="form-row">
          <label className="field">
            <span>Categoría *</span>
            <select value={form.category_id} onChange={(e) => update('category_id', e.target.value)} required>
              <option value="">Seleccionar…</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Condición</span>
            <select value={form.condition} onChange={(e) => update('condition', e.target.value)}>
              <option value="nuevo">Nuevo</option>
              <option value="como_nuevo">Como nuevo</option>
              <option value="usado">Usado</option>
              <option value="mal">En mal estado / para piezas</option>
            </select>
          </label>
        </div>

        <AttributeFields fields={catFields} values={attrs} onChange={(k, v) => setAttrs((a) => ({ ...a, [k]: v }))} />

        <div className="form-row form-row-3">
          <label className="field">
            <span>Precio *</span>
            <input type="number" min="0" step="0.01" value={form.price_usd} onChange={(e) => update('price_usd', e.target.value)} placeholder="120" required />
          </label>
          <label className="field">
            <span>Moneda</span>
            <select value={form.currency} onChange={(e) => update('currency', e.target.value)}>
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Precio anterior (oferta)</span>
            <input type="number" min="0" step="0.01" value={form.original_price} onChange={(e) => update('original_price', e.target.value)} placeholder="Opcional" />
          </label>
        </div>
        <PriceHint s={priceHint} price={Number(form.price_usd) || 0} editing={!!editId} onUse={(v) => update('price_usd', String(v))} />

        <div className="form-row">
          <label className="field">
            <span>Tipo de anuncio</span>
            <select value={form.price_period} onChange={(e) => update('price_period', e.target.value)}>
              <option value="">Venta</option>
              {PERIODS.map((p) => (
                <option key={p.id} value={p.id}>Alquiler {p.label}</option>
              ))}
            </select>
          </label>
          <div className="field">
            <span>&nbsp;</span>
            <small className="hint">{form.price_period ? `El precio se mostrará «/ ${form.price_period}». Los alquileres no descuentan stock.` : 'Se descuenta stock con cada compra confirmada.'}</small>
          </div>
        </div>

        <div className="form-row form-row-3">
          <label className="field">
            <span>{form.price_period ? 'Unidades disponibles *' : 'Stock disponible *'}</span>
            <input type="number" min="1" step="1" value={form.stock} onChange={(e) => update('stock', e.target.value)} required />
          </label>
          <label className="field">
            <span>Provincia *</span>
            <select value={form.province} onChange={(e) => update('province', e.target.value)}>
              {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Municipio</span>
            <input type="text" value={form.city} onChange={(e) => update('city', e.target.value)} placeholder="Ej: Plaza de la Revolución" />
          </label>
        </div>

        <label className="field">
          <span>Teléfono / WhatsApp</span>
          <input type="tel" value={form.phone} onChange={(e) => update('phone', e.target.value)} placeholder="5 123 4567" />
        </label>

        <div className="checks">
          <label className="check-card">
            <input type="checkbox" checked={form.negotiable} onChange={(e) => update('negotiable', e.target.checked)} />
            <Handshake size={18} strokeWidth={1.6} />
            <span>Precio negociable</span>
          </label>
          <label className="check-card">
            <input type="checkbox" checked={form.free_shipping} onChange={(e) => update('free_shipping', e.target.checked)} />
            <Truck size={18} strokeWidth={1.6} />
            <span>Envío gratis</span>
          </label>
          <label className="check-card">
            <input type="checkbox" checked={form.made_in_cuba} onChange={(e) => update('made_in_cuba', e.target.checked)} />
            <Leaf size={18} strokeWidth={1.6} />
            <span>Hecho en Cuba</span>
          </label>
          <label className={`check-card ${catSlug && PERMUTA_CATEGORIES.includes(catSlug) ? 'is-suggested' : ''}`}>
            <input type="checkbox" checked={form.permuta} onChange={(e) => update('permuta', e.target.checked)} />
            <Repeat size={18} strokeWidth={1.6} />
            <span>Acepto permuta</span>
          </label>
        </div>

        <label className="field">
          <span>Descripción</span>
          <textarea rows={6} value={form.description} onChange={(e) => update('description', e.target.value)} placeholder="Estado, tiempo de uso, qué incluye, garantía, formas de pago y entrega…" />
        </label>

        <div className="field">
          <span>Fotos ({images.length}/{maxPhotos}) · la primera será la portada</span>
          <input ref={fileRef} type="file" accept="image/*" multiple onChange={onPickImages} style={{ display: 'none' }} />
          <div className="image-preview">
            {images.map((img, i) => (
              <div key={img + i} className="image-preview-item">
                <img src={storageUrl(img)} alt={`Imagen ${i + 1}`} />
                {i === 0 && <span className="cover-tag">Portada</span>}
                <button type="button" onClick={() => setImages((p) => p.filter((_, idx) => idx !== i))} className="img-remove" aria-label="Quitar foto"><X size={12} /></button>
              </div>
            ))}
            {images.length < maxPhotos && (
              <button type="button" className="image-add" onClick={() => fileRef.current?.click()} disabled={uploading}>
                <ImagePlus size={22} strokeWidth={1.5} />
                <span>{uploading ? 'Subiendo…' : 'Añadir fotos'}</span>
              </button>
            )}
          </div>
          <small className="muted">
            {uploadMsg || 'Las fotos se optimizan en tu teléfono antes de subirlas: cargan rápido y gastan pocos datos. También se borra la ubicación GPS que guardan algunas cámaras.'}
          </small>
        </div>

        {error && <Alert kind="error">{error}</Alert>}

        <div className="form-actions">
          <button type="submit" className="btn btn-primary btn-lg" disabled={saving || uploading || atListingLimit}>
            {saving ? 'Guardando…' : editId ? 'Guardar cambios' : 'Publicar artículo'}
          </button>
          <Link to={editId ? '/mis-publicaciones' : '/'} className="btn btn-ghost">Cancelar</Link>
        </div>
      </form>
    </div>
  )
}
