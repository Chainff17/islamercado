import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FileText, Lock } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { whatsappLink } from '../lib/cuba'
import { CONTACT_EMAIL, mailto } from '../lib/site'

const UPDATED = '27 de noviembre de 2026'

function useAdminWhatsapp() {
  const [wa, setWa] = useState('')
  useEffect(() => {
    supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'admin_whatsapp')
      .maybeSingle()
      .then(({ data }) => {
        const v = typeof data?.value === 'string' ? data.value : ''
        setWa(v.replace(/[^\d+]/g, ''))
      })
  }, [])
  return wa
}

function Contact() {
  const wa = useAdminWhatsapp()
  return (
    <>
      al correo <a href={mailto('Consulta sobre IslaMercado')}>{CONTACT_EMAIL}</a>
      {wa && (
        <>
          {' '}o{' '}
          <a href={whatsappLink(wa, 'Hola, les escribo sobre IslaMercado (términos / privacidad).') ?? undefined} target="_blank" rel="noreferrer">
            por WhatsApp
          </a>
        </>
      )}
    </>
  )
}

function LegalShell({ icon, title, children, other }: { icon: ReactNode; title: string; children: ReactNode; other: ReactNode }) {
  return (
    <div className="page legal-page">
      <div className="page-head">
        <h1 className="page-title">
          {icon} {title}
        </h1>
        <p className="page-sub">Última actualización: {UPDATED}</p>
      </div>
      <article className="card legal-body">{children}</article>
      <p className="legal-other">{other}</p>
    </div>
  )
}

/** /terminos — Términos y condiciones de uso */
export function Terms() {
  return (
    <LegalShell
      icon={<FileText size={24} strokeWidth={1.6} className="title-icon" />}
      title="Términos y condiciones"
      other={
        <>
          Lee también la <Link to="/privacidad">Política de privacidad</Link> y los consejos para{' '}
          <Link to="/seguridad">comprar y vender seguro</Link>.
        </>
      }
    >
      <p className="legal-lead">
        Bienvenido a IslaMercado. Al crear una cuenta o usar el sitio aceptas estas condiciones. Están escritas en lenguaje
        sencillo; si algo no queda claro, escríbenos.
      </p>

      <h2>1. Qué es IslaMercado</h2>
      <p>
        IslaMercado es un sitio de anuncios clasificados que pone en contacto a personas que quieren comprar y vender en Cuba.{' '}
        <strong>No somos el vendedor ni el comprador</strong>: no fabricamos, guardamos, enviamos ni cobramos los productos
        anunciados. El trato, el pago y la entrega se acuerdan directamente entre las partes.
      </p>

      <h2>2. Tu cuenta</h2>
      <ul>
        <li>Debes tener al menos 18 años, o usar el sitio con permiso de un adulto responsable.</li>
        <li>Los datos que pongas deben ser reales. Una persona, una cuenta: las cuentas falsas o duplicadas se pueden cerrar.</li>
        <li>
          Cuida tu contraseña. Te recomendamos activar la <Link to="/perfil">verificación en 2 pasos</Link>. Eres responsable de lo
          que se haga desde tu cuenta.
        </li>
        <li>
          Puedes eliminar tu cuenta cuando quieras desde <Link to="/perfil">Mi perfil → Eliminar mi cuenta</Link>.
        </li>
      </ul>

      <h2>3. Qué no se puede publicar</h2>
      <p>Está prohibido anunciar, vender o pedir:</p>
      <ul>
        <li>Armas, municiones, explosivos o piezas para fabricarlos.</li>
        <li>Drogas, medicamentos controlados o con receta, y sustancias ilegales.</li>
        <li>Productos robados, falsificados o de contrabando, y documentos de identidad.</li>
        <li>Animales en peligro de extinción o productos de especies protegidas.</li>
        <li>Contenido sexual, servicios sexuales o cualquier contenido que involucre a menores.</li>
        <li>Datos personales de otras personas, cuentas bancarias de terceros o “trabajos” para mover dinero.</li>
        <li>Esquemas de inversión, préstamos o premios “garantizados”, y cualquier forma de estafa.</li>
        <li>Cualquier otra cosa cuya venta prohíba la ley vigente.</li>
      </ul>
      <p>
        Algunos anuncios pasan por una revisión automática o manual antes de mostrarse. Podemos ocultar o borrar anuncios que
        incumplan estas normas sin previo aviso.
      </p>

      <h2>4. Normas de convivencia</h2>
      <ul>
        <li>Describe tus productos con honestidad y usa fotos reales. Indica el precio y el estado.</li>
        <li>No hagas spam, no publiques el mismo anuncio muchas veces y no insultes ni acoses a nadie.</li>
        <li>Las reseñas deben reflejar una experiencia real con el vendedor.</li>
        <li>
          Si ves algo raro, usa el botón <strong>Denunciar</strong>. Revisamos las denuncias y podemos suspender cuentas.
        </li>
      </ul>

      <h2>5. Compras, pagos y entregas</h2>
      <p>
        El precio, la forma de pago (Transfermóvil, EnZona, Zelle, efectivo u otra) y la entrega se acuerdan entre comprador y
        vendedor. IslaMercado no cobra, no retiene dinero y no garantiza la calidad, la legalidad ni la entrega de lo anunciado.
        Te recomendamos seguir nuestros <Link to="/seguridad">consejos de seguridad</Link>: ver el producto antes de pagar,
        guardar comprobantes y desconfiar de pagos por adelantado a desconocidos.
      </p>
      <p>
        Cuando haces un pedido, el vendedor puede <strong>aceptarlo o rechazarlo</strong> y, después, marcarlo como enviado.
        Solo el comprador confirma que lo recibió. Si el comprador no lo confirma, el pedido se cierra automáticamente 7 días
        después de marcado como enviado. Si hay un problema con la entrega, avísale al vendedor (y a nosotros) antes de ese plazo.
      </p>

      <h2>6. Planes para vendedores</h2>
      <p>
        Cualquier cuenta puede publicar gratis con el plan <strong>Vecino</strong> (hasta 3 anuncios activos, sin destacados).
        Para publicar más se necesita un <Link to="/planes">plan de pago</Link>, que se activa cuando un administrador comprueba el
        comprobante de pago que subes. Si un plan de pago vence, la cuenta vuelve al plan Vecino: siguen visibles los 3 anuncios
        subidos más recientemente y el resto se pausa (no se borra nada). Cada plan dura el tiempo indicado y no se renueva solo. Si el pago no se puede verificar, el
        plan no se activa y puedes contactarnos para aclararlo. Si suspendemos una cuenta por incumplir estas normas, no se
        devuelve el tiempo de plan que quedaba.
      </p>
      <p>
        Con un plan de pago puedes «subir» cada anuncio al principio de la lista cada cierto tiempo (según tu plan).{' '}
        <strong>Invita a un vendedor:</strong> si una persona se registra con tu enlace o tu número de usuario y activa su
        primer plan pagado, te regalamos 30 días de plan (una vez por persona invitada). No vale invitarse a uno mismo con otra
        cuenta: si detectamos abusos, anulamos el premio.
      </p>

      <h2>7. Suspensión de cuentas</h2>
      <p>
        Podemos limitar, suspender o cerrar cuentas que incumplan estos términos, intenten estafar, pongan en riesgo a otros
        usuarios o abusen del sitio. Cuando sea posible, te diremos el motivo.
      </p>

      <h2>8. Contenido que publicas</h2>
      <p>
        Lo que publicas (textos y fotos) sigue siendo tuyo. Nos das permiso para mostrarlo en IslaMercado mientras el anuncio esté
        publicado. Solo publica fotos tuyas o que tengas derecho a usar.
      </p>

      <h2>9. Responsabilidad</h2>
      <p>
        Hacemos lo posible para que el sitio funcione bien y sea seguro, pero se ofrece “tal cual”: puede haber cortes o errores.
        En la medida que permita la ley, IslaMercado no responde por pérdidas derivadas de los tratos entre usuarios, de lo que
        ellos publican, ni de fallos de conexión.
      </p>

      <h2>10. Cambios</h2>
      <p>
        Podemos actualizar estos términos. Si el cambio es importante lo avisaremos en el sitio. Si sigues usando IslaMercado
        después del cambio, aceptas la nueva versión.
      </p>

      <h2>11. Contacto</h2>
      <p>
        ¿Dudas o reclamos? Escríbenos <Contact />.
      </p>
    </LegalShell>
  )
}

/** /privacidad — Política de privacidad */
export function Privacy() {
  return (
    <LegalShell
      icon={<Lock size={24} strokeWidth={1.6} className="title-icon" />}
      title="Política de privacidad"
      other={
        <>
          Lee también los <Link to="/terminos">Términos y condiciones</Link>.
        </>
      }
    >
      <p className="legal-lead">
        Tu privacidad nos importa. Aquí te contamos qué datos guardamos, para qué, quién los ve y cómo borrarlos. Recogemos solo lo
        necesario para que el mercado funcione.
      </p>

      <h2>1. Qué datos guardamos</h2>
      <ul>
        <li>
          <strong>Cuenta:</strong> correo electrónico, nombre de usuario y contraseña. La contraseña se guarda cifrada: nadie,
          tampoco nosotros, puede leerla. Al registrarte te asignamos un <strong>número de usuario</strong> de 12 dígitos
          al azar, que es único, no cambia nunca y no se vuelve a dar a nadie aunque borres tu cuenta. Es visible en tu perfil
          público para que te puedan identificar.
        </li>
        <li>
          <strong>Perfil:</strong> teléfono o WhatsApp (obligatorio para publicar) y la foto de perfil, si la pones.
        </li>
        <li>
          <strong>Anuncios:</strong> textos, precio, fotos, provincia y municipio (no guardamos tu dirección exacta).
        </li>
        <li>
          <strong>Actividad:</strong> mensajes, preguntas y respuestas, pedidos (incluida la dirección y el teléfono de entrega que
          escribas), favoritos, carrito, reseñas, denuncias y tus alertas de búsqueda. Si te registraste con una invitación,
          guardamos quién te invitó.
        </li>
        <li>
          <strong>Notificaciones:</strong> si las activas en un dispositivo, guardamos la dirección técnica que da tu navegador
          para poder enviarte avisos. Se borra al cerrar sesión en ese dispositivo.
        </li>
        <li>
          <strong>Planes:</strong> el comprobante de pago que subes para activar un plan.
        </li>
        <li>
          <strong>Datos técnicos:</strong> registros de seguridad del servidor (por ejemplo, la dirección IP al iniciar sesión)
          para detectar abusos, y estadísticas de visitas <strong>anónimas</strong>: qué páginas se ven y de dónde llegan las
          visitas (por ejemplo, desde un enlace de Facebook). Para contar visitantes usamos un código al azar guardado en tu
          navegador, que no está unido a tu cuenta. No usamos Google Analytics ni servicios externos de estadísticas.
        </li>
      </ul>

      <h2>2. Fotos: borramos la ubicación</h2>
      <p>
        Muchas cámaras guardan dentro de la foto el lugar exacto (GPS) donde se tomó. Al subir una foto, IslaMercado la optimiza en
        tu propio teléfono y <strong>borra esos datos ocultos antes de enviarla</strong>.
      </p>

      <h2>3. Para qué los usamos</h2>
      <ul>
        <li>Crear y proteger tu cuenta, y enviarte correos de confirmación, recuperación y seguridad.</li>
        <li>Mostrar tus anuncios y permitir que compradores y vendedores se comuniquen.</li>
        <li>Revisar pagos de planes, moderar anuncios y atender denuncias.</li>
        <li>Prevenir estafas, spam y abusos.</li>
      </ul>
      <p>
        <strong>No vendemos tus datos</strong> ni los usamos para publicidad. Tampoco usamos cookies de rastreo ni herramientas de
        publicidad.
      </p>

      <h2>4. Qué ve cada persona</h2>
      <ul>
        <li>
          <strong>Cualquier visitante:</strong> tus anuncios publicados, tu nombre de usuario, tu foto de perfil, tus reseñas y las
          preguntas públicas de tus anuncios. Tu teléfono o WhatsApp se muestra en tus anuncios para que te puedan contactar.
        </li>
        <li>
          <strong>Solo las personas implicadas:</strong> los mensajes privados y los pedidos (comprador y vendedor).
        </li>
        <li>
          <strong>Administradores:</strong> pueden ver comprobantes de pago, denuncias y lo necesario para moderar. Sus acciones
          quedan registradas.
        </li>
        <li>Tu correo electrónico no se muestra a otros usuarios.</li>
      </ul>

      <h2>5. Dónde se guardan</h2>
      <p>
        Los datos se guardan en servidores de <strong>Supabase</strong> (base de datos y archivos) y el sitio se sirve desde{' '}
        <strong>GitHub Pages</strong>. Los correos se envían a través de un proveedor de correo. Estos proveedores pueden estar
        fuera de Cuba y solo tratan los datos para prestar su servicio. Las conexiones van cifradas (HTTPS) y el acceso a la base
        de datos está limitado por reglas de seguridad para cada usuario.
      </p>

      <h2>6. Almacenamiento en tu dispositivo</h2>
      <p>
        Usamos el almacenamiento local del navegador para mantener tu sesión iniciada y recordar preferencias como el modo
        ahorro de datos, y un código al azar para las estadísticas anónimas de visitas. Si instalas IslaMercado como aplicación, el navegador guarda una copia de la web para que cargue más rápido.
        Puedes borrar todo esto desde los ajustes del navegador.
      </p>

      <h2>7. Cuánto tiempo los guardamos</h2>
      <p>
        Mientras tengas cuenta. Si eliminas un anuncio, se borra. Los comprobantes de pago de planes se conservan para poder
        resolver reclamos, y los registros de moderación se guardan para prevenir abusos. Las estadísticas anónimas de visitas
        se borran a los 13 meses.
      </p>

      <h2>8. Tus derechos: ver, corregir y borrar</h2>
      <ul>
        <li>
          Puedes ver y cambiar tus datos en <Link to="/perfil">Mi perfil</Link> y editar o borrar tus anuncios en{' '}
          <Link to="/mis-publicaciones">Mis anuncios</Link>.
        </li>
        <li>
          Puedes <strong>eliminar tu cuenta</strong> en <Link to="/perfil">Mi perfil → Eliminar mi cuenta</Link>. Se borran tu
          perfil, tus anuncios y sus fotos, tus mensajes, favoritos, pedidos, preguntas y reseñas. No se puede deshacer.
        </li>
        <li>
          Si tu cuenta está suspendida o tienes otra petición, escríbenos <Contact /> y te responderemos lo antes posible.
        </li>
      </ul>

      <h2>9. Menores</h2>
      <p>IslaMercado no está dirigido a menores de 18 años sin la supervisión de un adulto.</p>

      <h2>10. Cambios</h2>
      <p>Si cambiamos esta política de forma importante, lo avisaremos en el sitio.</p>
    </LegalShell>
  )
}
