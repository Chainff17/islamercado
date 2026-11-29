/**
 * Compresión de imágenes en el propio teléfono / navegador antes de subirlas.
 *
 * - Reduce el lado mayor (1600 px para anuncios) y re-codifica en WebP (o JPEG si el
 *   navegador no sabe generar WebP). Una foto de móvil de 4–8 MB queda en ~150–300 KB.
 * - Corrige la orientación (EXIF) y elimina los metadatos, incluida la ubicación GPS
 *   que muchos teléfonos guardan dentro de la foto.
 * - Si la foto ya es pequeña y ligera, se sube tal cual.
 */

export interface CompressOptions {
  /** Lado mayor máximo en píxeles */
  maxSide?: number
  /** Calidad 0–1 */
  quality?: number
  /** Si el original pesa menos que esto y ya cabe en maxSide, no se toca */
  skipBelowBytes?: number
}

export const MAX_INPUT_BYTES = 25 * 1024 * 1024

const COMPRESSIBLE = /^image\/(jpeg|jpg|png|webp|heic|heif|avif|bmp)$/i

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      /* algunos navegadores no aceptan la opción: probamos con <img> */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    // El <img> ya está decodificado; liberamos la URL en el siguiente ciclo
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * Devuelve un File comprimido listo para subir. Lanza un Error con un mensaje en español
 * si la imagen no se puede leer (p. ej. formato no compatible con el navegador).
 */
export async function compressImage(file: File, opts: CompressOptions = {}): Promise<File> {
  const { maxSide = 1600, quality = 0.8, skipBelowBytes = 350 * 1024 } = opts
  if (file.type === 'image/gif') return file // conservar animaciones
  if (!COMPRESSIBLE.test(file.type || 'image/jpeg')) return file
  if (file.size > MAX_INPUT_BYTES) throw new Error(`"${file.name}" es demasiado grande (máx. 25 MB).`)

  let source: ImageBitmap | HTMLImageElement
  try {
    source = await decode(file)
  } catch {
    throw new Error(`No se pudo leer "${file.name}". Usa una foto JPG, PNG o WebP.`)
  }
  const w = 'naturalWidth' in source ? source.naturalWidth : source.width
  const h = 'naturalHeight' in source ? source.naturalHeight : source.height
  if (!w || !h) throw new Error(`No se pudo leer "${file.name}".`)

  const scale = Math.min(1, maxSide / Math.max(w, h))
  if (scale === 1 && file.size <= skipBelowBytes && /jpe?g|webp/i.test(file.type)) {
    if ('close' in source) source.close()
    return file
  }

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  // Fondo blanco: los PNG con transparencia no quedan negros al pasar a JPEG
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  if ('close' in source) source.close()

  let blob = await toBlob(canvas, 'image/webp', quality)
  // Safari antiguo devuelve PNG cuando no sabe generar WebP
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality)
  if (!blob) return file
  // Si por lo que sea pesa más que el original (y no hacía falta reducirla), nos quedamos con el original
  if (blob.size >= file.size && scale === 1) return file

  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 60) || 'foto'
  return new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: Date.now() })
}

/** Texto amigable con el tamaño: 1,2 MB / 240 KB */
export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}
