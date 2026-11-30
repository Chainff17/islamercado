// Toques cubanos: apodos de provincia, dichos populares y saludos.

/** Apodo o seña de identidad de cada provincia (para «Explora tu provincia»). */
export const PROVINCE_NICKNAMES: Record<string, string> = {
  'Pinar del Río': 'Tierra de vegueros',
  Artemisa: 'El Jardín de Cuba',
  'La Habana': 'La ciudad de las columnas',
  Mayabeque: 'Tierra de cañaverales',
  Matanzas: 'La Atenas de Cuba',
  Cienfuegos: 'La Perla del Sur',
  'Villa Clara': 'Tierra de parrandas',
  'Sancti Spíritus': 'Cuna de la guayabera',
  'Ciego de Ávila': 'La ciudad de los portales',
  'Camagüey': 'La ciudad de los tinajones',
  'Las Tunas': 'El balcón del Oriente',
  Granma: 'Bayamo, cuna del himno',
  'Holguín': 'La ciudad de los parques',
  'Santiago de Cuba': 'La tierra caliente',
  'Guantánamo': 'Tierra del changüí',
  'Isla de la Juventud': 'La Isla del Tesoro',
}

/** Dichos y refranes de la calle cubana. Se muestra uno distinto cada día. */
export const DICHOS = [
  'A falta de pan, casabe.',
  'Quien tiene un amigo tiene un central.',
  'Camarón que se duerme se lo lleva la corriente.',
  'Cuentas claras conservan amistades.',
  'Lo barato sale caro.',
  'El que busca, encuentra.',
  'Al que madruga, Dios lo ayuda.',
  'Donde come uno, comen dos.',
  'Hoy por ti, mañana por mí.',
  'Poco a poco se llega lejos.',
  'No hay mal que por bien no venga.',
  'Más vale pájaro en mano que cien volando.',
  'El que no tiene de congo tiene de carabalí.',
  'Del dicho al hecho hay un gran trecho.',
  'A caballo regalado no se le mira el colmillo.',
  'Pa’ luego es tarde.',
  'Agua que no has de beber, déjala correr.',
  'El que tiene padrino se bautiza.',
] as const

/** El dicho de hoy (cambia a medianoche, igual para todos). */
export function dichoDelDia(date = new Date()): string {
  const start = Date.UTC(date.getFullYear(), 0, 0)
  const day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 864e5)
  return DICHOS[(day + date.getFullYear()) % DICHOS.length]
}

/** Saludo según la hora: «¡Buenos días!», «¡Buenas tardes!»… */
export function saludo(date = new Date()): string {
  const h = date.getHours()
  if (h < 5) return '¡Buenas noches'
  if (h < 12) return '¡Buenos días'
  if (h < 19) return '¡Buenas tardes'
  return '¡Buenas noches'
}
