/**
 * Datos propios de cada categoría (se guardan en listings.attributes).
 * Los usa el formulario de publicar, la ficha del anuncio, la tarjeta y los filtros.
 */
export type AttrValue = string | number | boolean

export interface AttrField {
  key: string
  label: string
  type: 'select' | 'number' | 'text' | 'bool'
  options?: string[]
  unit?: string
  placeholder?: string
  min?: number
  max?: number
  /** Cómo se filtra en /buscar: igual, desde (≥), hasta (≤) o texto parecido */
  filter?: 'eq' | 'min' | 'max' | 'like'
  /** Se muestra en la tarjeta del anuncio */
  card?: boolean
}

const YEAR_NOW = new Date().getFullYear()

const MARCAS_AUTO = ['Lada', 'Moskvich', 'Toyota', 'Hyundai', 'Kia', 'Geely', 'Peugeot', 'Renault', 'Citroën', 'Volkswagen', 'Mitsubishi', 'Suzuki', 'Chevrolet', 'Ford', 'Fiat', 'MG', 'BYD', 'Chery', 'Mercedes-Benz', 'BMW', 'Audi', 'Nissan', 'Honda', 'Mazda', 'Jeep', 'Polski Fiat', 'Otra']
const MARCAS_MOTO = ['Suzuki', 'Yamaha', 'Honda', 'MZ', 'Jawa', 'Karpaty', 'Bajaj', 'Haojue', 'Lifan', 'Yadea', 'Bucatti', 'Mishozuki', 'Otra']
const MARCAS_TEL = ['Apple', 'Samsung', 'Xiaomi', 'Redmi', 'POCO', 'Motorola', 'Huawei', 'Honor', 'Oppo', 'Realme', 'Tecno', 'Infinix', 'ZTE', 'Google', 'Nokia', 'Otra']
const MARCAS_PC = ['HP', 'Dell', 'Lenovo', 'Asus', 'Acer', 'Apple', 'MSI', 'Toshiba', 'Samsung', 'Microsoft', 'Ensamblada', 'Otra']

export const CATEGORY_FIELDS: Record<string, AttrField[]> = {
  vehiculos: [
    { key: 'tipo', label: 'Tipo', type: 'select', options: ['Carro', 'Moto', 'Motorina', 'Bicicleta', 'Triciclo', 'Camión', 'Guagua', 'Piezas'], filter: 'eq', card: true },
    { key: 'marca', label: 'Marca', type: 'select', options: [...new Set([...MARCAS_AUTO, ...MARCAS_MOTO])].sort((a, b) => (a === 'Otra' ? 1 : b === 'Otra' ? -1 : a.localeCompare(b))), filter: 'eq' },
    { key: 'modelo', label: 'Modelo', type: 'text', placeholder: 'Ej: 2107, Corolla, Jog', filter: 'like' },
    { key: 'anio', label: 'Año', type: 'number', min: 1900, max: YEAR_NOW + 1, placeholder: 'Ej: 2012', filter: 'min', card: true },
    { key: 'km', label: 'Kilometraje', type: 'number', unit: 'km', min: 0, max: 2000000, placeholder: 'Ej: 85000', filter: 'max', card: true },
    { key: 'combustible', label: 'Combustible', type: 'select', options: ['Gasolina', 'Diésel', 'Eléctrico', 'Híbrido'], filter: 'eq' },
    { key: 'transmision', label: 'Caja', type: 'select', options: ['Mecánica', 'Automática'], filter: 'eq' },
  ],
  inmuebles: [
    { key: 'tipo', label: 'Tipo', type: 'select', options: ['Casa', 'Apartamento', 'Habitación', 'Terreno', 'Local', 'Casa de playa'], filter: 'eq', card: true },
    { key: 'operacion', label: 'Operación', type: 'select', options: ['Venta', 'Renta', 'Renta por días', 'Solo permuta'], filter: 'eq', card: true },
    { key: 'cuartos', label: 'Cuartos', type: 'number', min: 0, max: 30, filter: 'min', card: true },
    { key: 'banos', label: 'Baños', type: 'number', min: 0, max: 20, filter: 'min', card: true },
    { key: 'm2', label: 'Superficie', type: 'number', unit: 'm²', min: 0, max: 100000, filter: 'min' },
    { key: 'garaje', label: 'Garaje', type: 'bool' },
    { key: 'placa', label: 'Placa libre', type: 'bool' },
    { key: 'amueblado', label: 'Amueblado', type: 'bool' },
    { key: 'agua', label: 'Agua las 24 h (tanque/cisterna)', type: 'bool' },
  ],
  telefonia: [
    { key: 'marca', label: 'Marca', type: 'select', options: MARCAS_TEL, filter: 'eq', card: true },
    { key: 'modelo', label: 'Modelo', type: 'text', placeholder: 'Ej: iPhone 13, Redmi Note 12', filter: 'like' },
    { key: 'almacenamiento', label: 'Almacenamiento', type: 'select', options: ['16', '32', '64', '128', '256', '512', '1024'], unit: 'GB', filter: 'min', card: true },
    { key: 'ram', label: 'RAM', type: 'select', options: ['2', '3', '4', '6', '8', '12', '16'], unit: 'GB', filter: 'min' },
    { key: 'bateria', label: 'Salud de batería', type: 'number', unit: '%', min: 1, max: 100 },
    { key: 'liberado', label: 'Liberado', type: 'bool' },
    { key: 'doble_sim', label: 'Doble SIM', type: 'bool' },
  ],
  computacion: [
    { key: 'tipo', label: 'Tipo', type: 'select', options: ['Laptop', 'PC de escritorio', 'Tablet', 'Monitor', 'Impresora', 'Piezas', 'Accesorios'], filter: 'eq', card: true },
    { key: 'marca', label: 'Marca', type: 'select', options: MARCAS_PC, filter: 'eq' },
    { key: 'procesador', label: 'Procesador', type: 'text', placeholder: 'Ej: Core i5 10ma, Ryzen 5', filter: 'like' },
    { key: 'ram', label: 'RAM', type: 'select', options: ['2', '4', '8', '12', '16', '32', '64'], unit: 'GB', filter: 'min', card: true },
    { key: 'almacenamiento', label: 'Disco', type: 'select', options: ['64', '128', '256', '512', '1024', '2048'], unit: 'GB', filter: 'min', card: true },
    { key: 'ssd', label: 'Disco SSD', type: 'bool' },
  ],
  electrodomesticos: [
    { key: 'tipo', label: 'Tipo', type: 'select', options: ['Refrigerador', 'Freezer', 'Lavadora', 'Split / aire', 'Cocina', 'Olla reina / arrocera', 'Microondas', 'Ventilador', 'Batidora', 'Otro'], filter: 'eq', card: true },
    { key: 'marca', label: 'Marca', type: 'text', placeholder: 'Ej: Samsung, LG, Midea', filter: 'like' },
    { key: 'garantia', label: 'Con garantía', type: 'bool' },
  ],
  energia: [
    { key: 'tipo', label: 'Tipo', type: 'select', options: ['Planta eléctrica', 'Panel solar', 'Batería', 'Inversor', 'Estación de energía (EcoFlow…)', 'Kit solar completo', 'Otro'], filter: 'eq', card: true },
    { key: 'potencia', label: 'Potencia', type: 'number', unit: 'W', min: 0, max: 100000, placeholder: 'Ej: 3000', filter: 'min', card: true },
    { key: 'capacidad', label: 'Capacidad', type: 'number', unit: 'Wh', min: 0, max: 100000, placeholder: 'Ej: 2048' },
    { key: 'combustible', label: 'Combustible', type: 'select', options: ['Gasolina', 'Diésel', 'Gas', 'Solar', 'No aplica'] },
  ],
  moda: [
    { key: 'para', label: 'Para', type: 'select', options: ['Mujer', 'Hombre', 'Unisex', 'Niña', 'Niño'], filter: 'eq', card: true },
    { key: 'talla', label: 'Talla', type: 'text', placeholder: 'Ej: M, 38, 10', filter: 'eq', card: true },
  ],
  ninos: [
    { key: 'edad', label: 'Edad', type: 'select', options: ['0–6 meses', '6–12 meses', '1–3 años', '3–6 años', '6–12 años', '12+ años'], filter: 'eq', card: true },
  ],
  mascotas: [
    { key: 'especie', label: 'Especie', type: 'select', options: ['Perro', 'Gato', 'Ave', 'Pez', 'Otro'], filter: 'eq', card: true },
    { key: 'raza', label: 'Raza', type: 'text', placeholder: 'Ej: Poodle, Pastor alemán', filter: 'like' },
    { key: 'vacunado', label: 'Vacunado', type: 'bool' },
  ],
  empleos: [
    { key: 'jornada', label: 'Jornada', type: 'select', options: ['Tiempo completo', 'Medio tiempo', 'Por horas', 'Temporal'], filter: 'eq', card: true },
    { key: 'sector', label: 'Sector', type: 'select', options: ['MIPYME', 'Cuentapropista', 'Estatal', 'Cooperativa', 'Extranjero / remoto'], filter: 'eq', card: true },
    { key: 'experiencia', label: 'Experiencia', type: 'select', options: ['Sin experiencia', '1 año', '2+ años', '5+ años'] },
  ],
  servicios: [
    { key: 'tipo', label: 'Servicio', type: 'select', options: ['Reparación', 'Construcción', 'Clases', 'Belleza', 'Mensajería', 'Transporte', 'Eventos', 'Informática', 'Otro'], filter: 'eq', card: true },
    { key: 'a_domicilio', label: 'A domicilio', type: 'bool' },
  ],
}

/** Categorías donde la permuta es habitual (se resalta en el formulario). */
export const PERMUTA_CATEGORIES = ['vehiculos', 'inmuebles', 'telefonia', 'computacion', 'electronica']

export function fieldsFor(slug: string | undefined | null): AttrField[] {
  return slug ? CATEGORY_FIELDS[slug] ?? [] : []
}

/** Texto legible de un valor: «2012», «85.000 km», «256 GB», «Sí». */
export function formatAttr(f: AttrField, v: AttrValue | undefined | null): string {
  if (v === undefined || v === null || v === '') return ''
  if (f.type === 'bool') return v ? 'Sí' : ''
  if (f.type === 'number' || (f.unit && /^\d+$/.test(String(v)))) {
    const n = Number(v)
    if (!Number.isFinite(n)) return String(v)
    if (f.key === 'anio') return String(n)
    if (f.unit === 'GB' && n >= 1024) return `${n / 1024} TB`
    return `${n.toLocaleString('es-ES')}${f.unit ? ` ${f.unit}` : ''}`
  }
  return String(v)
}

/** Resumen corto para la tarjeta: «Carro · 2012 · 85.000 km» */
export function cardSummary(slug: string | undefined, attrs: Record<string, AttrValue> | undefined | null): string {
  if (!attrs) return ''
  const parts: string[] = []
  for (const f of fieldsFor(slug)) {
    if (!f.card) continue
    let s = formatAttr(f, attrs[f.key])
    if (!s) continue
    if (f.key === 'cuartos') s = `${attrs[f.key]} cuarto${Number(attrs[f.key]) === 1 ? '' : 's'}`
    if (f.key === 'banos') s = `${attrs[f.key]} baño${Number(attrs[f.key]) === 1 ? '' : 's'}`
    parts.push(s)
    if (parts.length === 3) break
  }
  return parts.join(' · ')
}

/** Limpia lo que se va a guardar: números como número, sin campos vacíos ni ajenos a la categoría. */
export function cleanAttributes(slug: string | undefined, raw: Record<string, AttrValue>): Record<string, AttrValue> {
  const out: Record<string, AttrValue> = {}
  for (const f of fieldsFor(slug)) {
    const v = raw[f.key]
    if (v === undefined || v === null || v === '' || v === false) continue
    if (f.type === 'bool') out[f.key] = true
    else if (f.type === 'number' || (f.type === 'select' && f.unit)) {
      const n = Number(String(v).replace(',', '.'))
      if (Number.isFinite(n) && n >= 0) out[f.key] = n
    } else out[f.key] = String(v).trim().slice(0, 60)
  }
  return out
}

/** Prefijo de los filtros de datos en la URL de /buscar (a.marca=Lada, a.anio=2010) */
export const ATTR_PARAM = 'a.'

/** id → slug de las categorías (tabla fija `categories`, igual en todos los entornos). */
const SLUG_BY_ID: Record<number, string> = {
  1: 'vehiculos', 2: 'inmuebles', 3: 'telefonia', 4: 'electronica', 5: 'computacion', 6: 'electrodomesticos',
  7: 'energia', 8: 'hogar', 9: 'moda', 10: 'deportes', 11: 'musica', 12: 'mascotas', 13: 'ninos',
  14: 'herramientas', 15: 'agro', 16: 'servicios', 17: 'empleos', 18: 'otros',
}
export function slugForCategory(id: number | null | undefined): string | undefined {
  return id ? SLUG_BY_ID[id] : undefined
}
