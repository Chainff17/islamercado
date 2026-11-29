# islamercado

**Isla Mercado** — marketplace cubano para publicar y buscar artículos usados, con
chat entre comprador y vendedor, favoritos y reseñas.

## Diseño

Interfaz cálida inspirada en La Habana: fondo crema, terracota (`#b4532f`) como color
principal, verde oliva para acciones secundarias, mosaicos de categoría en tonos pastel y
titulares en **Fraunces** (serif) con texto en **DM Sans**. Iconos de `lucide-react`.

- **Cabecera**: logo de palma, buscador, píldora **Ahorro** (modo bajo consumo de datos: imágenes
  ligeras y sin ilustraciones), carrito, notificaciones, *Mi cuenta* y **Publicar anuncio**.
- **Sub-navegación**: Categorías ▾, Inicio, Anuncios recientes, Favoritos, **Mapa** y selector
  de provincia (*Toda Cuba* o una de las 16), que filtra todo el sitio y se recuerda en el navegador.

## Funcionalidades (estilo Mercado Libre, hecho para Cuba 🇨🇺)

- **Home**: hero *"Tu isla, tu mercado."*, *Explora por categoría*, *Anuncios recientes*
  (con filtros y orden), sección **Hecho en Cuba** y "Así de fácil".
- **Anuncios**: precios en la moneda del vendedor (`18.500 CUP`, `320 USD / mes`), sello
  **Hecho en Cuba** y **alquileres** con precio por mes/semana/día/noche/hora.
- **Mapa** (`/mapa`): anuncios por provincia sobre un mapa de Cuba (Leaflet).
- **Categorías** (`/categorias`): todas las categorías con su número de anuncios.
- **Búsqueda y filtros**: texto (título + descripción), categoría, **16 provincias**, condición,
  rango de precio, solo ofertas, orden y paginación.
- **Ficha de producto**: galería, precio con descuento y equivalencia en **CUP/MLC**, stock,
  selector de cantidad, **Comprar ahora**, **Agregar al carrito**, envío gratis,
  **Preguntas y respuestas**, reputación del vendedor, WhatsApp (+53), relacionados.
- **Carrito** persistente en Supabase (por usuario) con control de stock.
- **Checkout**: datos de entrega (provincia/municipio/dirección), métodos de pago cubanos
  (Transfermóvil, Zelle, efectivo CUP/USD/MLC, contra entrega). Se crea **un pedido por vendedor y
  moneda**, con totales separados por moneda; se descuenta stock (salvo en alquileres) y se notifica al vendedor por mensaje (RPC `place_order`).
- **Mis compras / Mis ventas**: estados *Pendiente → Confirmado → En camino → Entregado* o
  *Cancelado* (restaura stock), contacto por WhatsApp y calificación del vendedor al recibir.
- **Mis publicaciones**: editar, pausar, reactivar, marcar vendida, eliminar.
- **Publicar**: venta o alquiler (con periodo), moneda (USD/CUP/MLC), precio anterior (oferta),
  stock, negociable, envío gratis, *Hecho en Cuba* y fotos según el plan del vendedor.
- **Planes de vendedor** (`/planes`) y **panel de administración** (`/admin`): ver abajo.
- **Mensajes**, **Favoritos**, **perfil de vendedor**, **Auth** por email.
- Responsive, en español, `HashRouter` para que las rutas profundas funcionen en GitHub Pages.

## Planes para vendedores (suscripciones)

Comprar es gratis; **para publicar hace falta un plan activo** aprobado por el administrador.

| Plan | Precio | Anuncios activos | Fotos | Destacados | Extras |
|---|---|---|---|---|---|
| **Emprendedor** | 5 USD/mes | 5 | 4 | — | Carrito, pedidos y WhatsApp |
| **Negocio** ⭐ | 12 USD/mes | 25 | 8 | 3 | Insignia «Vendedor verificado», estadísticas de visitas |
| **Tienda** | 25 USD/mes | Ilimitados | 12 | 10 | Insignia «Tienda oficial», sección *Tiendas oficiales* en la portada, estadísticas |

- Descuentos por pago adelantado: **3 meses −10 %**, **6 meses −15 %**, **12 meses −25 %**.
  Se puede pagar en USD, MLC o CUP (al cambio configurado en `app_settings.cup_rate`).
- **Flujo**: el vendedor elige plan en `/planes` → paga (Transfermóvil, EnZona, Zelle o efectivo)
  → envía el n.º de transacción y/o la foto del comprobante → el admin lo **aprueba o rechaza
  (con motivo)** en `/admin` → el plan se activa al momento.
- Renovar el mismo plan suma el tiempo al que queda; cambiar de plan reemplaza el anterior.
- Si el plan vence, los anuncios **se ocultan pero no se borran** y vuelven a verse al renovar.
  Nadie puede comprar anuncios de vendedores sin plan (`place_order` lo valida).
- Los límites se aplican **en la base de datos** (trigger `enforce_seller_plan`), no solo en la web.
- **Panel `/admin`**: pagos pendientes (ver comprobante, WhatsApp, aprobar/rechazar), planes
  activos (+1 mes, cancelar), historial, **alta directa** (p. ej. pago en efectivo en persona) y
  **Planes y pagos** (datos de pago que ven los vendedores, tasa CUP, WhatsApp, precios y límites).
- Administradores: tabla `app_admins` (inicialmente `chain.ff17@icloud.com`). Para añadir otro:
  `insert into app_admins (user_id) select id from auth.users where email = 'otro@correo.com';`

## Stack

- **React 18 + Vite + TypeScript**
- **react-router-dom v6** (SPA con rutas)
- **@supabase/supabase-js** (data, auth y storage)
- **lucide-react**, **Leaflet** (mapa, cargado bajo demanda), **@fontsource-variable** (Fraunces, DM Sans)
- **Supabase** (Postgres 17) — base de datos, auth y almacenamiento de imágenes

## Desarrollo local

```bash
npm install
cp .env.example .env    # y completar con las claves de Supabase
npm run dev             # servidor en http://localhost:5173
npm run build           # compila a dist/ (tsc + vite build)
npm run preview         # preview del build
```

## Despliegue (GitHub Pages)

El proyecto está configurado para desplegarse automáticamente a GitHub Pages:

- `.github/workflows/deploy.yml` — al recibir un push a `main`, compila (`npm run build`)
  y publica `dist/` en GitHub Pages.
- **URL de producción**: `https://chainff17.github.io/islamercado/`
- `vite.config.ts` usa `base: './'` para servir desde el subpath `/islamercado/`.
- `scripts/postbuild.mjs` genera `dist/404.html`, que redirige al root y permite que
  las rutas del SPA (ej. `/publicacion/<id>`) funcionen en Pages.

Para desplegar: subir el trabajo a `main` (por push o PR). El workflow hace el resto.

## Supabase

La configuración oficial de Supabase de **este repositorio** (islamercado) está en:

- **`supabase.config.json`** — datos del proyecto (ref, región, URLs).
- **`.env`** — variables `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (no versionadas).
- **`.env.example`** — plantilla para clonar/cambiar de máquina.

### Configuración del cliente en producción (GitHub Pages)

El `.env` no se versiona, así que la compilación de GitHub Actions no lo tiene. Por eso
`src/lib/supabase.ts` incluye la **URL y la clave `anon` pública** del proyecto como valores por
defecto (la clave anon es pública por diseño: viaja en el JavaScript y los datos están protegidos
por RLS en todas las tablas). Si defines `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` en `.env`
o como *variables* del repositorio en GitHub, esos valores tienen prioridad.
**Nunca** pongas la clave `service_role` en el código del cliente.

### Proyecto correspondiente

| Campo | Valor |
| --- | --- |
| Proyecto | `IslaMercado` |
| Ref | `qkyffagepdpkfwodjwzc` |
| Región | `us-east-1` |
| API URL | `https://qkyffagepdpkfwodjwzc.supabase.co` |
| Base de datos | `db.qkyffagepdpkfwodjwzc.supabase.co` (Postgres 17) |

> El proyecto anterior (`chain`, ref `xaumytmotnokdqbnxjgx`) se conserva como copia de seguridad.
> Para levantar el esquema en un proyecto vacío aplica, en orden, todos los archivos de
> `supabase/migrations/` (empezando por `20261126000000_base_schema.sql`).

> ⚠️ **Este Supabase es distinto al del "Gestor de Transferencias y pagos".**
> Cada proyecto tiene su propio `project_ref`, sus propias API keys y sus propias tablas.
> Nunca uses las claves ni las tablas del Gestor (gestor_snapshots, gestor_preferencias, etc.)
> para islamercado, ni viceversa. Para trabajar en islamercado, usa siempre los valores de
> `supabase.config.json` y `.env` de este repositorio.

### Tablas principales

- `categories`, `listings`, `profiles`, `reviews`, `messages`, `favorites`
- `cart_items`, `orders`, `order_items`, `questions` (marketplace estilo Mercado Libre)
- `subscription_plans`, `seller_subscriptions`, `app_settings`, `app_admins` (planes de vendedor);
  RPC `request_subscription`, `admin_review_subscription`, `admin_grant_subscription`,
  `admin_update_subscription`, `admin_list_subscriptions`, `my_seller_status`, `get_seller_badges`,
  `get_official_stores`. Bucket **privado** `payment-receipts` para comprobantes.
- Todas con **RLS** activa. Los pedidos solo se crean/modifican vía RPC `SECURITY DEFINER`.
- **RPC**: `place_order(...)` (checkout atómico: valida stock, crea pedidos por vendedor,
  descuenta stock, notifica y vacía el carrito) y `update_order_status(p_order, p_status)`.
- Migraciones SQL versionadas en `supabase/migrations/`.
- **Storage**: bucket público `listing-images` (lectura abierta; subida/borrado restringidos
  al folder del usuario autenticado).
- **RPC**: `increment_listing_views(p_id uuid)` — incrementa `listings.views` al entrar a
  una publicación.
- **Trigger**: `handle_new_user()` crea automáticamente el perfil al registrarse.

### Configuración de Auth

- `site_url`: `https://chainff17.github.io/islamercado/`
- Redirectos permitidos: la URL de producción (`/islamercado` y `/*`) y la del Gestor.
- Registro con email enabled, `mailer_autoconfirm=true`, refresh token rotación.

## Seguridad y moderación

Migración: `supabase/migrations/20261128004524_security_moderation.sql` (aplicada en Supabase).

**Base de datos (no se puede saltar desde el navegador):**
- `user_bans` + `admin_ban_user` / `admin_unban_user`: la cuenta suspendida no puede entrar (`auth.users.banned_until`), publicar, comprar, preguntar, opinar ni escribir; sus anuncios dejan de verse.
- `listings.blocked_at/blocked_reason` + `admin_block_listing` / `admin_unblock_listing`: el anuncio bloqueado solo lo ve su dueño (con el motivo).
- `reports` + `report_content(...)`: denuncias de anuncios o usuarios (máx. 10/día, sin duplicados) y `admin_list_reports` / `admin_resolve_report`.
- `admin_audit`: registro inalterable de cada acción del administrador (suspensiones, bloqueos, pagos aprobados, cambios de planes/ajustes).
- Límites anti-spam: 15 mensajes/min y 300/día, 10 preguntas/hora, 30 anuncios/día, 30 pedidos/hora.
- Integridad: el destinatario solo puede marcar un mensaje como leído; el vendedor solo puede responder preguntas (no editarlas) ni preguntar en su propio anuncio; las opiniones exigen un pedido **entregado**; el vendedor no puede tocar visitas, fecha ni bloqueo; las fotos deben estar en su propia carpeta del Storage; nombres reservados (`admin`, `soporte`, `islamercado`…) y teléfonos validados.
- `is_admin()` exige **AAL2** (código de 2 pasos verificado) si el administrador tiene 2FA activado.
- Bucket `listing-images`: máx. 8 MB y solo JPG/PNG/WebP/GIF.

**Web:** contraseña de 8+ caracteres con letras y números y medidor de fuerza, confirmación de correo, “¿Olvidaste tu contraseña?” (`/recuperar`, `/restablecer`), 2FA con app de autenticación (Perfil → Seguridad), aviso de cuenta suspendida, botones *Denunciar*, consejos de compra segura, página `/seguridad`, pestañas *Denuncias*, *Usuarios* y *Registro* en `/admin`, y Content-Security-Policy en el build.

**Pendiente en el panel de Supabase (no se puede hacer por API desde aquí):**
1. *Authentication → Emails → SMTP Settings*: configurar un SMTP real (Brevo, Resend, Gmail con contraseña de aplicación…). El host actual no es válido, y sin SMTP no llegan los correos de confirmación ni de recuperación.
2. Después: *Authentication → Sign In / Providers → Email* → activar **Confirm email**.
3. *Authentication → Policies/Passwords*: longitud mínima **8**, “letters and digits” y (plan Pro) “Prevent leaked passwords”.
4. *Sign In / Providers → Apple*: desactivar (está activado con un client ID de prueba).
5. *Emails → Templates*: traducir al español; activar las notificaciones de “contraseña cambiada” y “correo cambiado”.
