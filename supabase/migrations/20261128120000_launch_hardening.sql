-- =====================================================================
-- IslaMercado · Seguridad para el lanzamiento público
--   1. Permisos de la API al mínimo
--   2. Administrador: verificación en 2 pasos OBLIGATORIA + alta por invitación
--   3. Vendedores: verificación, teléfono obligatorio, límites para cuentas nuevas
--   4. Moderación: anuncios en revisión, palabras prohibidas, ocultación por denuncias
--   5. Funciones del panel de administración
-- Requiere las migraciones anteriores. Idempotente.
-- =====================================================================

-- ---------------------------------------------------------------------------
-- 1. Permisos de la API
-- ---------------------------------------------------------------------------
-- TRUNCATE no respeta RLS: nadie desde la API debe tenerlo.
REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
-- Visitantes sin sesión: solo lectura
REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon;
-- Tablas que solo se escriben mediante funciones del servidor
REVOKE INSERT, UPDATE, DELETE ON public.app_admins, public.seller_subscriptions, public.user_bans,
  public.admin_audit, public.reports, public.orders, public.order_items FROM authenticated;
REVOKE ALL ON public.app_admins FROM anon;

-- ---------------------------------------------------------------------------
-- 2. Administrador
-- ---------------------------------------------------------------------------
-- Permisos de admin SOLO con la verificación en 2 pasos superada en la sesión actual (aal2).
-- Sin 2FA activado, la cuenta conserva el rol pero no puede usar el panel.
CREATE OR REPLACE FUNCTION public.is_admin(p_uid uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_uid IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.app_admins WHERE user_id = p_uid)
    AND (p_uid IS DISTINCT FROM auth.uid() OR coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2');
$$;

-- Invitaciones de administrador: el rol se concede cuando la persona confirma su correo.
CREATE TABLE IF NOT EXISTS public.admin_invites (
  email text PRIMARY KEY CHECK (email = lower(btrim(email))),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_invites FROM anon, authenticated;
INSERT INTO public.admin_invites (email) VALUES ('chain.ff17@icloud.com') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.grant_invited_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.admin_invites WHERE email = lower(NEW.email)) THEN
    INSERT INTO public.app_admins (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
    DELETE FROM public.admin_invites WHERE email = lower(NEW.email);
    INSERT INTO public.admin_audit (admin_id, action, target_type, target_id, details)
    VALUES (NULL, 'admin_granted', 'user', NEW.id::text, jsonb_build_object('email', lower(NEW.email), 'via', 'invitación'));
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.grant_invited_admin() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS zz_grant_invited_admin ON auth.users;
CREATE TRIGGER zz_grant_invited_admin AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.grant_invited_admin();
-- Por si la cuenta ya existe y está confirmada
INSERT INTO public.app_admins (user_id)
SELECT u.id FROM auth.users u JOIN public.admin_invites i ON i.email = lower(u.email)
WHERE u.email_confirmed_at IS NOT NULL ON CONFLICT DO NOTHING;
DELETE FROM public.admin_invites i USING auth.users u
WHERE i.email = lower(u.email) AND u.email_confirmed_at IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Vendedores: verificación y confianza
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS verified_at timestamptz;

-- Columnas de moderación (se usan en las funciones de abajo)
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'approved';
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS moderation_note text;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS moderated_at timestamptz;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS moderated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS submitted_at timestamptz;
DO $$ BEGIN
  ALTER TABLE public.listings ADD CONSTRAINT listings_moderation_status_check CHECK (moderation_status IN ('pending','approved','rejected'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS idx_listings_moderation_pending ON public.listings(submitted_at) WHERE moderation_status = 'pending';

-- Cuenta nueva: menos de 7 días y sin verificar
CREATE OR REPLACE FUNCTION public.account_is_new(p_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT public.has_admin_role(p_uid) AND coalesce((
    SELECT p.verified_at IS NULL AND p.created_at > now() - interval '7 days'
    FROM public.profiles p WHERE p.id = p_uid), true);
$$;

-- Vendedor de confianza: verificado por el admin, o con 7+ días, 3+ anuncios aprobados y sin denuncias abiertas
CREATE OR REPLACE FUNCTION public.seller_is_trusted(p_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_admin_role(p_uid)
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = p_uid AND verified_at IS NOT NULL)
    OR (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = p_uid AND created_at < now() - interval '7 days')
      AND (SELECT count(*) FROM public.listings WHERE seller_id = p_uid AND moderation_status = 'approved' AND blocked_at IS NULL) >= 3
      AND NOT EXISTS (SELECT 1 FROM public.reports WHERE reported_user_id = p_uid AND status = 'open')
    );
$$;

-- Perfiles: la verificación solo la cambia el admin; cambiar el teléfono la retira
CREATE OR REPLACE FUNCTION public.guard_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_reserved boolean; v_admin_op boolean := coalesce(current_setting('islamercado.admin_op', true), '') = 'on';
BEGIN
  NEW.username := left(btrim(regexp_replace(coalesce(NEW.username, ''), '[<>"`]', '', 'g')), 40);
  NEW.phone := nullif(btrim(coalesce(NEW.phone, '')), '');
  v_reserved := NEW.username ~* '^(admin|administra|islamercado|isla_mercado|soporte|moderador|staff|oficial|verificad)';
  IF TG_OP = 'INSERT' THEN
    IF NEW.username = '' OR v_reserved THEN
      NEW.username := 'usuario_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
    END IF;
    NEW.verified_at := NULL;
  ELSE
    NEW.id := OLD.id;
    NEW.created_at := OLD.created_at;
    IF NEW.username = '' THEN
      RAISE EXCEPTION 'El nombre de usuario no puede estar vacío.' USING ERRCODE = 'P0001';
    END IF;
    IF v_reserved AND NEW.username IS DISTINCT FROM OLD.username AND NOT public.has_admin_role(NEW.id) THEN
      RAISE EXCEPTION 'Ese nombre de usuario está reservado. Elige otro.' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.phone IS NOT NULL AND NEW.phone !~ '^\+?[0-9 ()-]{6,20}$' THEN
      RAISE EXCEPTION 'El teléfono no es válido. Usa solo números, por ejemplo 53 5 1234567.' USING ERRCODE = 'P0001';
    END IF;
    IF NOT v_admin_op THEN
      NEW.verified_at := OLD.verified_at;
      -- Un vendedor verificado que cambia de teléfono o de nombre pierde la verificación
      IF OLD.verified_at IS NOT NULL AND (NEW.phone IS DISTINCT FROM OLD.phone OR NEW.username IS DISTINCT FROM OLD.username) THEN
        NEW.verified_at := NULL;
        INSERT INTO public.admin_audit (admin_id, action, target_type, target_id, details)
        VALUES (NULL, 'verification_removed', 'user', NEW.id::text, jsonb_build_object('reason', 'cambió teléfono o nombre'));
      END IF;
    END IF;
  END IF;
  IF NEW.avatar_url IS NOT NULL AND char_length(NEW.avatar_url) > 500 THEN
    NEW.avatar_url := NULL;
  END IF;
  RETURN NEW;
END; $$;

-- ---------------------------------------------------------------------------
-- 4. Moderación de anuncios
-- ---------------------------------------------------------------------------

-- Palabras y frases vigiladas: 'review' = el anuncio pasa a revisión; 'block' = no se puede publicar
CREATE TABLE IF NOT EXISTS public.moderation_terms (
  term text PRIMARY KEY CHECK (char_length(btrim(term)) BETWEEN 2 AND 60),
  action text NOT NULL DEFAULT 'review' CHECK (action IN ('review','block')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.moderation_terms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS moderation_terms_admin ON public.moderation_terms;
CREATE POLICY moderation_terms_admin ON public.moderation_terms FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
REVOKE ALL ON public.moderation_terms FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.moderation_terms TO authenticated;

INSERT INTO public.moderation_terms (term, action) VALUES
  -- Pagos típicos de estafa
  ('western union', 'review'), ('moneygram', 'review'), ('ria money', 'review'),
  ('tarjeta de regalo', 'review'), ('gift card', 'review'), ('giftcard', 'review'),
  ('bitcoin', 'review'), ('usdt', 'review'), ('binance', 'review'), ('cripto', 'review'), ('criptomoneda', 'review'),
  ('pago por adelantado', 'review'), ('pago adelantado', 'review'), ('pagar por adelantado', 'review'),
  ('deposito previo', 'review'), ('deposito por adelantado', 'review'), ('solo transferencia previa', 'review'),
  ('envio desde el extranjero', 'review'), ('ganancia garantizada', 'review'), ('dinero facil', 'review'),
  ('inversion segura', 'review'), ('multiplica tu dinero', 'review'), ('prestamo inmediato', 'review'),
  -- Enlaces externos (posible phishing)
  ('http', 'review'), ('https', 'review'), ('www', 'review'), ('bit ly', 'review'), ('t me', 'review'),
  -- Artículos prohibidos
  ('arma de fuego', 'block'), ('armas de fuego', 'block'), ('municion', 'block'), ('municiones', 'block'),
  ('cocaina', 'block'), ('marihuana', 'block'), ('cripy', 'block'), ('quimico', 'review'),
  ('pasaporte falso', 'block'), ('documentos falsos', 'block'), ('carnet falso', 'block'),
  ('billetes falsos', 'block'), ('dinero falso', 'block'), ('cuentas hackeadas', 'block'),
  ('pistola', 'review'), ('escopeta', 'review'), ('revolver', 'review'), ('medicamentos controlados', 'review'),
  ('sin receta', 'review'), ('carne de res', 'review'), ('langosta', 'review')
ON CONFLICT (term) DO NOTHING;

-- Texto normalizado: minúsculas, sin tildes, solo letras y números separados por un espacio
CREATE OR REPLACE FUNCTION public._mod_norm(p text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT ' ' || btrim(regexp_replace(lower(translate(coalesce(p, ''), 'áéíóúüñÁÉÍÓÚÜÑàèìòùÀÈÌÒÙ', 'aeiouunaeiouunaeiouaeiou')), '[^a-z0-9]+', ' ', 'g')) || ' ';
$$;

-- Devuelve la frase vigilada que aparece (las de bloqueo primero) o NULL
CREATE OR REPLACE FUNCTION public.moderation_match(p_text text, OUT action text, OUT term text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.action, t.term FROM public.moderation_terms t
  WHERE strpos(public._mod_norm(p_text), public._mod_norm(t.term)) > 0
  ORDER BY (t.action = 'block') DESC, char_length(t.term) DESC
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.moderation_match(text) FROM public, anon, authenticated;

-- Visibilidad pública: solo anuncios aprobados
DROP POLICY IF EXISTS listings_select ON public.listings;
CREATE POLICY listings_select ON public.listings FOR SELECT USING (
  (status = 'active' AND moderation_status = 'approved' AND blocked_at IS NULL AND public.seller_is_active(seller_id))
  OR auth.uid() = seller_id
  OR public.is_admin()
);

-- Guardia de anuncios (reemplaza la anterior)
CREATE OR REPLACE FUNCTION public.guard_listing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_img text;
  v_count int;
  v_limit int;
  v_phone text;
  v_match record;
  v_content_changed boolean;
  v_trusted boolean;
BEGIN
  -- Operaciones internas (reponer stock, ocultación automática, etc.)
  IF current_setting('islamercado.skip_plan_check', true) = 'on' THEN RETURN NEW; END IF;
  IF v_uid IS NULL OR public.is_admin() THEN RETURN NEW; END IF;

  IF public.is_banned(v_uid) THEN
    RAISE EXCEPTION 'Tu cuenta está suspendida. No puedes publicar ni modificar anuncios.' USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Teléfono / WhatsApp obligatorio para vender
    SELECT phone INTO v_phone FROM public.profiles WHERE id = v_uid;
    IF v_phone IS NULL THEN
      RAISE EXCEPTION 'Añade tu teléfono o WhatsApp en «Mi perfil» antes de publicar. Los compradores lo necesitan para contactarte.' USING ERRCODE = 'P0001';
    END IF;
    IF coalesce(btrim(NEW.phone), '') = '' THEN NEW.phone := v_phone; END IF;

    -- Límite diario (más bajo para cuentas nuevas)
    v_limit := CASE WHEN public.account_is_new(v_uid) THEN 3 ELSE 30 END;
    SELECT count(*) INTO v_count FROM public.listings
      WHERE seller_id = NEW.seller_id AND created_at > now() - interval '24 hours';
    IF v_count >= v_limit THEN
      IF v_limit = 3 THEN
        RAISE EXCEPTION 'Las cuentas nuevas pueden publicar hasta 3 anuncios al día durante la primera semana.' USING ERRCODE = 'P0001';
      END IF;
      RAISE EXCEPTION 'Has publicado demasiados anuncios hoy. Inténtalo de nuevo mañana.' USING ERRCODE = 'P0001';
    END IF;
    NEW.views := 0;
    NEW.created_at := now();
    NEW.blocked_at := NULL;
    NEW.blocked_reason := NULL;
    v_content_changed := true;
  ELSE
    -- Campos que el vendedor no puede tocar
    NEW.seller_id := OLD.seller_id;
    NEW.created_at := OLD.created_at;
    NEW.blocked_at := OLD.blocked_at;
    NEW.blocked_reason := OLD.blocked_reason;
    NEW.moderation_status := OLD.moderation_status;
    NEW.moderation_note := OLD.moderation_note;
    NEW.moderated_at := OLD.moderated_at;
    NEW.moderated_by := OLD.moderated_by;
    NEW.submitted_at := OLD.submitted_at;
    IF coalesce(current_setting('islamercado.views_bump', true), '') <> 'on' THEN
      NEW.views := OLD.views;
    END IF;
    v_content_changed := NEW.title IS DISTINCT FROM OLD.title
      OR NEW.description IS DISTINCT FROM OLD.description
      OR NEW.images IS DISTINCT FROM OLD.images
      OR NEW.category_id IS DISTINCT FROM OLD.category_id
      OR NEW.phone IS DISTINCT FROM OLD.phone;
  END IF;

  -- Las fotos deben estar en la carpeta del propio vendedor (evita enlazar imágenes externas)
  IF TG_OP = 'INSERT' OR NEW.images IS DISTINCT FROM OLD.images THEN
    FOREACH v_img IN ARRAY coalesce(NEW.images, '{}'::text[]) LOOP
      IF NOT (v_img LIKE NEW.seller_id::text || '/%'
              OR (TG_OP = 'UPDATE' AND v_img = ANY (coalesce(OLD.images, '{}'::text[])))) THEN
        RAISE EXCEPTION 'Las fotos deben subirse desde IslaMercado.' USING ERRCODE = 'P0001';
      END IF;
    END LOOP;
  END IF;

  -- Moderación del contenido
  IF v_content_changed THEN
    SELECT * INTO v_match FROM public.moderation_match(coalesce(NEW.title, '') || ' ' || coalesce(NEW.description, ''));
    IF v_match.action = 'block' THEN
      RAISE EXCEPTION 'Tu anuncio incluye contenido que no está permitido en IslaMercado («%»). Revisa las normas de publicación.', v_match.term USING ERRCODE = 'P0001';
    END IF;
    v_trusted := public.seller_is_trusted(v_uid);
    IF v_match.action = 'review' OR NOT v_trusted OR (TG_OP = 'UPDATE' AND OLD.moderation_status <> 'approved') THEN
      NEW.moderation_status := 'pending';
      NEW.submitted_at := now();
      NEW.moderated_at := NULL;
      NEW.moderated_by := NULL;
      NEW.moderation_note := CASE
        WHEN v_match.action = 'review' THEN 'Revisión automática: contiene «' || v_match.term || '»'
        WHEN NOT v_trusted THEN 'Vendedor nuevo: revisión antes de publicar'
        ELSE 'Cambios enviados a revisión' END;
    ELSIF TG_OP = 'INSERT' THEN
      NEW.moderation_status := 'approved';
      NEW.moderation_note := NULL;
      NEW.submitted_at := now();
    END IF;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_a_guard_listing ON public.listings;
CREATE TRIGGER trg_a_guard_listing BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.guard_listing();

-- No se puede comprar ni añadir al carrito un anuncio en revisión o bloqueado
CREATE OR REPLACE FUNCTION public.guard_listing_available()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.listing_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.listings WHERE id = NEW.listing_id AND moderation_status = 'approved' AND blocked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Este anuncio no está disponible ahora mismo.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.guard_listing_available() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS trg_guard_order_item_available ON public.order_items;
CREATE TRIGGER trg_guard_order_item_available BEFORE INSERT ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_listing_available();
DROP TRIGGER IF EXISTS trg_guard_cart_available ON public.cart_items;
CREATE TRIGGER trg_guard_cart_available BEFORE INSERT ON public.cart_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_listing_available();

-- Mensajes: límites más bajos para cuentas nuevas
CREATE OR REPLACE FUNCTION public.guard_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count int; v_new boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF public.is_banned(NEW.sender_id) THEN
      RAISE EXCEPTION 'Tu cuenta está suspendida. No puedes enviar mensajes.' USING ERRCODE = 'P0001';
    END IF;
    v_new := public.account_is_new(NEW.sender_id);
    SELECT count(*) INTO v_count FROM public.messages WHERE sender_id = NEW.sender_id AND created_at > now() - interval '1 minute';
    IF v_count >= (CASE WHEN v_new THEN 5 ELSE 15 END) THEN
      RAISE EXCEPTION 'Estás enviando mensajes muy rápido. Espera un minuto.' USING ERRCODE = 'P0001';
    END IF;
    SELECT count(*) INTO v_count FROM public.messages WHERE sender_id = NEW.sender_id AND created_at > now() - interval '24 hours';
    IF v_count >= (CASE WHEN v_new THEN 60 ELSE 300 END) THEN
      RAISE EXCEPTION 'Llegaste al límite diario de mensajes. Inténtalo mañana.' USING ERRCODE = 'P0001';
    END IF;
    -- Cuentas nuevas: como mucho 15 conversaciones distintas al día (anti-spam masivo)
    IF v_new THEN
      SELECT count(DISTINCT listing_id) INTO v_count FROM public.messages
        WHERE sender_id = NEW.sender_id AND created_at > now() - interval '24 hours' AND listing_id <> NEW.listing_id;
      IF v_count >= 15 THEN
        RAISE EXCEPTION 'Las cuentas nuevas pueden escribir a 15 anuncios distintos al día.' USING ERRCODE = 'P0001';
      END IF;
    END IF;
    NEW.read_at := NULL;
    NEW.created_at := now();
  ELSE
    NEW.id := OLD.id;
    NEW.body := OLD.body;
    NEW.sender_id := OLD.sender_id;
    NEW.receiver_id := OLD.receiver_id;
    NEW.listing_id := OLD.listing_id;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END; $$;

-- Preguntas: límites más bajos para cuentas nuevas
CREATE OR REPLACE FUNCTION public.guard_question()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count int;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF public.is_banned(NEW.asker_id) THEN
      RAISE EXCEPTION 'Tu cuenta está suspendida. No puedes hacer preguntas.' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.listings WHERE id = NEW.listing_id AND seller_id = NEW.asker_id) THEN
      RAISE EXCEPTION 'No puedes preguntar en tu propio anuncio.' USING ERRCODE = 'P0001';
    END IF;
    SELECT count(*) INTO v_count FROM public.questions WHERE asker_id = NEW.asker_id AND created_at > now() - interval '1 hour';
    IF v_count >= (CASE WHEN public.account_is_new(NEW.asker_id) THEN 5 ELSE 10 END) THEN
      RAISE EXCEPTION 'Has hecho muchas preguntas en poco tiempo. Espera un rato.' USING ERRCODE = 'P0001';
    END IF;
    NEW.answer := NULL;
    NEW.answered_at := NULL;
    NEW.created_at := now();
  ELSE
    NEW.id := OLD.id;
    NEW.listing_id := OLD.listing_id;
    NEW.asker_id := OLD.asker_id;
    NEW.question := OLD.question;
    NEW.created_at := OLD.created_at;
    IF NEW.answer IS DISTINCT FROM OLD.answer THEN
      NEW.answered_at := CASE WHEN NEW.answer IS NULL THEN NULL ELSE now() END;
    END IF;
  END IF;
  RETURN NEW;
END; $$;

-- Pedidos: límites más bajos para cuentas nuevas
CREATE OR REPLACE FUNCTION public.guard_order()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count int;
BEGIN
  IF public.is_banned(NEW.buyer_id) THEN
    RAISE EXCEPTION 'Tu cuenta está suspendida. No puedes hacer compras.' USING ERRCODE = 'P0001';
  END IF;
  SELECT count(*) INTO v_count FROM public.orders WHERE buyer_id = NEW.buyer_id AND created_at > now() - interval '1 hour';
  IF v_count >= (CASE WHEN public.account_is_new(NEW.buyer_id) THEN 5 ELSE 30 END) THEN
    RAISE EXCEPTION 'Has hecho demasiados pedidos en poco tiempo. Espera un rato.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END; $$;

-- Denuncias: 3 personas distintas denuncian un anuncio => se oculta solo hasta que el admin lo revise
CREATE OR REPLACE FUNCTION public.report_content(p_listing uuid, p_user uuid, p_reason text, p_details text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_target uuid := p_user; v_id uuid; v_count int; v_title text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Inicia sesión para denunciar.'; END IF;
  IF p_listing IS NOT NULL THEN
    SELECT seller_id INTO v_target FROM public.listings WHERE id = p_listing;
    IF NOT FOUND THEN RAISE EXCEPTION 'Anuncio no encontrado.'; END IF;
  END IF;
  IF v_target IS NULL THEN RAISE EXCEPTION 'Indica qué quieres denunciar.'; END IF;
  IF v_target = v_uid THEN RAISE EXCEPTION 'No puedes denunciarte a ti mismo.'; END IF;
  IF p_reason NOT IN ('estafa','prohibido','falso','spam','ofensivo','otro') THEN RAISE EXCEPTION 'Motivo no válido.'; END IF;
  IF p_reason = 'otro' AND coalesce(btrim(p_details), '') = '' THEN RAISE EXCEPTION 'Cuéntanos brevemente qué pasó.'; END IF;
  SELECT count(*) INTO v_count FROM public.reports WHERE reporter_id = v_uid AND created_at > now() - interval '24 hours';
  IF v_count >= (CASE WHEN public.account_is_new(v_uid) THEN 3 ELSE 10 END) THEN
    RAISE EXCEPTION 'Has enviado muchas denuncias hoy. Inténtalo mañana.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.reports WHERE reporter_id = v_uid AND status = 'open'
             AND reported_user_id = v_target AND listing_id IS NOT DISTINCT FROM p_listing) THEN
    RAISE EXCEPTION 'Ya enviaste esta denuncia. La estamos revisando.';
  END IF;
  INSERT INTO public.reports (reporter_id, reported_user_id, listing_id, reason, details)
  VALUES (v_uid, v_target, p_listing, p_reason, nullif(left(btrim(coalesce(p_details, '')), 1000), ''))
  RETURNING id INTO v_id;

  IF p_listing IS NOT NULL AND NOT public.has_admin_role(v_target) THEN
    SELECT count(DISTINCT r.reporter_id) INTO v_count FROM public.reports r
      WHERE r.listing_id = p_listing AND r.status = 'open';
    IF v_count >= 3 THEN
      PERFORM set_config('islamercado.skip_plan_check', 'on', true);
      UPDATE public.listings SET moderation_status = 'pending', featured = false, submitted_at = now(),
        moderation_note = 'Oculto automáticamente: varias denuncias. El equipo lo está revisando.'
        WHERE id = p_listing AND moderation_status = 'approved'
        RETURNING title INTO v_title;
      PERFORM set_config('islamercado.skip_plan_check', 'off', true);
      IF v_title IS NOT NULL THEN
        INSERT INTO public.admin_audit (admin_id, action, target_type, target_id, details)
        VALUES (NULL, 'listing_auto_hidden', 'listing', p_listing::text, jsonb_build_object('title', v_title, 'reports', v_count));
      END IF;
    END IF;
  END IF;
  RETURN v_id;
END; $$;

-- ---------------------------------------------------------------------------
-- 5. Funciones del panel de administración
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_moderation(p_status text DEFAULT 'pending')
RETURNS TABLE (id uuid, title text, description text, price_usd numeric, currency text, price_period text, images text[],
  category_id int, province text, city text, phone text, status text, created_at timestamptz, submitted_at timestamptz,
  moderation_status text, moderation_note text, moderated_at timestamptz,
  seller_id uuid, seller_username text, seller_phone text, seller_verified boolean, seller_since timestamptz,
  seller_approved bigint, seller_open_reports bigint, seller_banned boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Solo el administrador.'; END IF;
  RETURN QUERY
  SELECT l.id, l.title, l.description, l.price_usd, l.currency, l.price_period, l.images,
    l.category_id, l.province, l.city, l.phone, l.status, l.created_at, l.submitted_at,
    l.moderation_status, l.moderation_note, l.moderated_at,
    p.id, p.username, p.phone, (p.verified_at IS NOT NULL), p.created_at,
    (SELECT count(*) FROM public.listings x WHERE x.seller_id = p.id AND x.moderation_status = 'approved'),
    (SELECT count(*) FROM public.reports r WHERE r.reported_user_id = p.id AND r.status = 'open'),
    public.is_banned(p.id)
  FROM public.listings l JOIN public.profiles p ON p.id = l.seller_id
  WHERE l.moderation_status = coalesce(p_status, 'pending')
  ORDER BY CASE WHEN coalesce(p_status, 'pending') = 'pending' THEN l.submitted_at END ASC NULLS LAST,
           coalesce(l.moderated_at, l.created_at) DESC
  LIMIT 200;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_moderate_listing(p_listing uuid, p_approve boolean, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_title text; v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Solo el administrador.'; END IF;
  IF NOT p_approve AND v_note IS NULL THEN RAISE EXCEPTION 'Indica al vendedor el motivo del rechazo.'; END IF;
  UPDATE public.listings SET
    moderation_status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    moderation_note = CASE WHEN p_approve THEN NULL ELSE v_note END,
    moderated_at = now(), moderated_by = auth.uid(),
    featured = CASE WHEN p_approve THEN featured ELSE false END
  WHERE id = p_listing RETURNING title INTO v_title;
  IF NOT FOUND THEN RAISE EXCEPTION 'Anuncio no encontrado.'; END IF;
  PERFORM public._audit(CASE WHEN p_approve THEN 'listing_approved' ELSE 'listing_rejected' END, 'listing', p_listing::text,
    jsonb_build_object('title', v_title, 'note', v_note));
END; $$;

CREATE OR REPLACE FUNCTION public.admin_set_verified(p_user uuid, p_verified boolean, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_name text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Solo el administrador.'; END IF;
  IF p_verified AND public.is_banned(p_user) THEN RAISE EXCEPTION 'No puedes verificar una cuenta suspendida.'; END IF;
  IF p_verified AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND phone IS NOT NULL) THEN
    RAISE EXCEPTION 'El usuario debe tener un teléfono en su perfil para verificarlo.';
  END IF;
  PERFORM set_config('islamercado.admin_op', 'on', true);
  UPDATE public.profiles SET verified_at = CASE WHEN p_verified THEN now() ELSE NULL END
    WHERE id = p_user RETURNING username INTO v_name;
  PERFORM set_config('islamercado.admin_op', 'off', true);
  IF NOT FOUND THEN RAISE EXCEPTION 'Usuario no encontrado.'; END IF;
  PERFORM public._audit(CASE WHEN p_verified THEN 'user_verified' ELSE 'user_unverified' END, 'user', p_user::text,
    jsonb_build_object('username', v_name, 'note', nullif(btrim(coalesce(p_note, '')), '')));
END; $$;

-- Lista de usuarios con verificación y 2FA
DROP FUNCTION IF EXISTS public.admin_list_users(text);
CREATE OR REPLACE FUNCTION public.admin_list_users(p_q text DEFAULT NULL)
RETURNS TABLE (id uuid, username text, email text, phone text, created_at timestamptz, email_confirmed boolean,
  last_sign_in_at timestamptz, plan_id text, active_listings bigint, open_reports bigint, banned boolean, ban_reason text,
  is_admin boolean, verified boolean, pending_listings bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Solo el administrador.'; END IF;
  RETURN QUERY
  SELECT p.id, p.username, u.email::text, p.phone, p.created_at, (u.email_confirmed_at IS NOT NULL), u.last_sign_in_at,
    public.active_plan_id(p.id),
    (SELECT count(*) FROM public.listings l WHERE l.seller_id = p.id AND l.status = 'active' AND l.moderation_status = 'approved'),
    (SELECT count(*) FROM public.reports r WHERE r.reported_user_id = p.id AND r.status = 'open'),
    (b.user_id IS NOT NULL), b.reason, public.has_admin_role(p.id), (p.verified_at IS NOT NULL),
    (SELECT count(*) FROM public.listings l WHERE l.seller_id = p.id AND l.moderation_status = 'pending')
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  LEFT JOIN public.user_bans b ON b.user_id = p.id
  WHERE coalesce(btrim(p_q), '') = '' OR p.username ILIKE '%' || p_q || '%' OR u.email ILIKE '%' || p_q || '%'
  ORDER BY (SELECT count(*) FROM public.reports r WHERE r.reported_user_id = p.id AND r.status = 'open') DESC, p.created_at DESC
  LIMIT 100;
END; $$;

-- Estado del usuario actual
CREATE OR REPLACE FUNCTION public.my_seller_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_sub public.seller_subscriptions%ROWTYPE; v_pending public.seller_subscriptions%ROWTYPE;
  v_last public.seller_subscriptions%ROWTYPE; v_ban public.user_bans%ROWTYPE; v_admin boolean; v_prof public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('is_admin', false, 'admin_role', false); END IF;
  v_admin := public.is_admin(v_uid);
  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_sub FROM public.seller_subscriptions
    WHERE user_id = v_uid AND status = 'active' AND now() >= starts_at AND now() < expires_at
    ORDER BY expires_at DESC LIMIT 1;
  SELECT * INTO v_pending FROM public.seller_subscriptions WHERE user_id = v_uid AND status = 'pending' LIMIT 1;
  SELECT * INTO v_last FROM public.seller_subscriptions WHERE user_id = v_uid ORDER BY coalesce(reviewed_at, created_at) DESC LIMIT 1;
  SELECT * INTO v_ban FROM public.user_bans WHERE user_id = v_uid;
  RETURN jsonb_build_object(
    'is_admin', v_admin,
    'admin_role', public.has_admin_role(v_uid),
    'mfa_enrolled', EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = v_uid AND f.status = 'verified'),
    'banned', CASE WHEN v_ban.user_id IS NULL THEN NULL ELSE jsonb_build_object('reason', v_ban.reason, 'since', v_ban.created_at) END,
    'verified', v_prof.verified_at IS NOT NULL,
    'trusted', public.seller_is_trusted(v_uid),
    'is_new', public.account_is_new(v_uid),
    'has_phone', v_prof.phone IS NOT NULL,
    'subscription', CASE WHEN v_sub.id IS NULL THEN NULL ELSE to_jsonb(v_sub) END,
    'pending', CASE WHEN v_pending.id IS NULL THEN NULL ELSE to_jsonb(v_pending) END,
    'last', CASE WHEN v_last.id IS NULL THEN NULL ELSE to_jsonb(v_last) END,
    'active_listings', (SELECT count(*) FROM public.listings WHERE seller_id = v_uid AND status = 'active'),
    'featured_listings', (SELECT count(*) FROM public.listings WHERE seller_id = v_uid AND status = 'active' AND featured),
    'blocked_listings', (SELECT count(*) FROM public.listings WHERE seller_id = v_uid AND blocked_at IS NOT NULL),
    'review_listings', (SELECT count(*) FROM public.listings WHERE seller_id = v_uid AND moderation_status = 'pending'),
    'rejected_listings', (SELECT count(*) FROM public.listings WHERE seller_id = v_uid AND moderation_status = 'rejected'),
    'pending_reviews', CASE WHEN v_admin THEN (SELECT count(*) FROM public.seller_subscriptions WHERE status = 'pending') ELSE 0 END,
    'open_reports', CASE WHEN v_admin THEN (SELECT count(*) FROM public.reports WHERE status = 'open') ELSE 0 END,
    'moderation_queue', CASE WHEN v_admin THEN (SELECT count(*) FROM public.listings WHERE moderation_status = 'pending') ELSE 0 END
  );
END; $$;

-- Tiendas oficiales: solo cuentan anuncios publicados
CREATE OR REPLACE FUNCTION public.get_official_stores()
RETURNS TABLE (user_id uuid, username text, province text, listings bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.username,
    (SELECT l.province FROM public.listings l WHERE l.seller_id = p.id AND l.status = 'active' AND l.moderation_status = 'approved' AND l.blocked_at IS NULL
      GROUP BY l.province ORDER BY count(*) DESC LIMIT 1),
    (SELECT count(*) FROM public.listings l WHERE l.seller_id = p.id AND l.status = 'active' AND l.moderation_status = 'approved' AND l.blocked_at IS NULL)
  FROM public.profiles p
  WHERE public.active_plan_id(p.id) = 'tienda' AND NOT public.is_banned(p.id)
  ORDER BY 4 DESC LIMIT 12;
$$;

-- Permisos de funciones
REVOKE ALL ON FUNCTION public.guard_listing() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_message() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_question() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_order() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_profile() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public._mod_norm(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.account_is_new(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.account_is_new(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.seller_is_trusted(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.seller_is_trusted(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.report_content(uuid, uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.report_content(uuid, uuid, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_list_moderation(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_moderation(text) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_moderate_listing(uuid, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_moderate_listing(uuid, boolean, text) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_set_verified(uuid, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_verified(uuid, boolean, text) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_list_users(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users(text) TO authenticated;
REVOKE ALL ON FUNCTION public.my_seller_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_seller_status() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_official_stores() TO anon, authenticated;
