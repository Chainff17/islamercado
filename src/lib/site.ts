/** Correo oficial de IslaMercado: contacto público y remitente de los correos de la cuenta. */
export const CONTACT_EMAIL = 'islamercadocuba@gmail.com'

/** Enlace mailto con asunto opcional. */
export function mailto(subject?: string): string {
  return `mailto:${CONTACT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`
}
