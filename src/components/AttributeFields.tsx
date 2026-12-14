import type { AttrField, AttrValue } from '../lib/attributes'

interface Props {
  fields: AttrField[]
  values: Record<string, AttrValue>
  onChange: (key: string, value: AttrValue) => void
}

/** Campos propios de la categoría en el formulario de publicar (marca, año, cuartos…). */
export default function AttributeFields({ fields, values, onChange }: Props) {
  if (!fields.length) return null
  const inputs = fields.filter((f) => f.type !== 'bool')
  const bools = fields.filter((f) => f.type === 'bool')
  return (
    <fieldset className="attr-fields">
      <legend>Características</legend>
      <p className="muted small">Opcional, pero los anuncios completos aparecen en más búsquedas y filtros.</p>
      <div className="attr-grid">
        {inputs.map((f) => {
          const v = values[f.key]
          const val = v === undefined || v === null || typeof v === 'boolean' ? '' : String(v)
          return (
            <label key={f.key} className="field">
              <span>
                {f.label}
                {f.unit ? ` (${f.unit})` : ''}
              </span>
              {f.type === 'select' ? (
                <select value={val} onChange={(e) => onChange(f.key, e.target.value)}>
                  <option value="">—</option>
                  {f.options!.map((o) => (
                    <option key={o} value={o}>
                      {f.unit === 'GB' && Number(o) >= 1024 ? `${Number(o) / 1024} TB` : o}
                      {f.unit && !(f.unit === 'GB' && Number(o) >= 1024) ? ` ${f.unit}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.type === 'number' ? 'number' : 'text'}
                  inputMode={f.type === 'number' ? 'numeric' : undefined}
                  min={f.min}
                  max={f.max}
                  maxLength={60}
                  value={val}
                  placeholder={f.placeholder}
                  onChange={(e) => onChange(f.key, e.target.value)}
                />
              )}
            </label>
          )
        })}
      </div>
      {bools.length > 0 && (
        <div className="attr-bools">
          {bools.map((f) => (
            <label key={f.key} className="check">
              <input type="checkbox" checked={!!values[f.key]} onChange={(e) => onChange(f.key, e.target.checked)} />
              <span>{f.label}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  )
}
