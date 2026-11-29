import L from 'leaflet'

/**
 * Fondo del mapa (mosaicos).
 *
 * Desde agosto de 2026 CARTO exige una clave de API: sin ella cada mosaico sale con la marca
 * «API KEY REQUIRED». Por eso:
 *  1. Si hay clave de CARTO (VITE_CARTO_KEY o PUBLIC_CARTO_KEY) → CARTO Voyager (el estilo original).
 *  2. Si no → OpenStreetMap estándar (gratis, sin clave; exige mostrar la atribución).
 *  3. Si los mosaicos fallan varias veces seguidas → Esri World Street Map como respaldo.
 *
 * La clave de CARTO es pública (viaja en la URL de cada mosaico); se protege restringiéndola
 * al dominio de la web en el panel de CARTO, no escondiéndola.
 */

/** Pega aquí la clave gratuita de CARTO (https://carto.com/basemaps/apikey) o usa VITE_CARTO_KEY. */
const PUBLIC_CARTO_KEY = ''

const CARTO_KEY = ((import.meta.env.VITE_CARTO_KEY as string | undefined) ?? '').trim() || PUBLIC_CARTO_KEY

interface TileSource {
  name: string
  url: string
  options: L.TileLayerOptions
}

const CARTO: TileSource = {
  name: 'carto',
  url: `https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_KEY)}`,
  options: {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 19,
  },
}

const OSM: TileSource = {
  name: 'osm',
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  options: {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">colaboradores de OpenStreetMap</a>',
    maxZoom: 19,
  },
}

const ESRI: TileSource = {
  name: 'esri',
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
  options: {
    attribution: 'Mapa &copy; <a href="https://www.esri.com" target="_blank" rel="noreferrer">Esri</a>, HERE, Garmin, &copy; OpenStreetMap',
    maxZoom: 19,
  },
}

/** Añade el fondo al mapa y cambia al siguiente proveedor si el actual no carga. */
export function addBaseLayer(map: L.Map): void {
  const chain = CARTO_KEY ? [CARTO, OSM, ESRI] : [OSM, ESRI]
  let idx = 0
  let layer: L.TileLayer | null = null

  const mount = () => {
    const src = chain[idx]
    let errors = 0
    let loadedOk = false
    layer = L.tileLayer(src.url, src.options)
    layer.on('tileload', () => {
      loadedOk = true
      errors = 0
    })
    layer.on('tileerror', () => {
      errors += 1
      // Varios fallos seguidos sin ningún mosaico bueno → probar el siguiente proveedor
      if (!loadedOk && errors >= 4 && idx < chain.length - 1) {
        map.removeLayer(layer!)
        idx += 1
        mount()
      }
    })
    layer.addTo(map)
  }
  mount()
}
