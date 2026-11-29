-- IslaMercado · Notificaciones push (Web Push) y canal de Telegram
--
-- La base de datos decide QUÉ avisar y A QUIÉN; la Edge Function «notify» solo entrega:
--   public.im_notify(payload) → pg_net → https://<proyecto>.supabase.co/functions/v1/notify
-- El secreto compartido vive en Vault (im_notify_secret) y en los secretos de la función (NOTIFY_SECRET).
-- pg_net envía DESPUÉS del commit: si la operación falla, no se manda nada.

CREATE EXTENSION IF NOT EXISTS pg_net;

-- ---------------------------------------------------------------------------
-- Suscripciones push (una por navegador/dispositivo)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE CHECK (endpoint ~ '^https://' AND char_length(endpoint) <= 1000),
  p256dh text NOT NULL CHECK (char_length(p256dh) BETWEEN 80 AND 120),
  auth text NOT NULL CHECK (char_length(auth) BETWEEN 16 AND 40),
  user_agent text CHECK (user_agent IS NULL OR char_length(user_agent) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON public.push_subscriptions (user_id);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS push_subscriptions_select_own ON public.push_subscriptions;
CREATE POLICY push_subscriptions_select_own ON public.push_subscriptions FOR SELECT TO authenticated USING (user_id = auth.uid());
REVOKE ALL ON public.push_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.push_subscriptions TO authenticated;

-- Guardar/actualizar la suscripción de este dispositivo. Si el navegador era de otra cuenta, pasa a la actual.
CREATE OR REPLACE FUNCTION public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Inicia sesión'; END IF;
  INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  VALUES (v_uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  ON CONFLICT (endpoint) DO UPDATE
    SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
        user_agent = EXCLUDED.user_agent, created_at = now();
  -- Máximo 10 dispositivos por cuenta: se borran los más antiguos
  DELETE FROM push_subscriptions WHERE id IN (
    SELECT id FROM push_subscriptions WHERE user_id = v_uid ORDER BY created_at DESC OFFSET 10
  );
END $$;
REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM push_subscriptions WHERE endpoint = p_endpoint AND user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.delete_push_subscription(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_push_subscription(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------
INSERT INTO public.app_settings (key, value)
VALUES ('site_url', 'https://chainff17.github.io/islamercado/')
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.im_site_url()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce((SELECT value FROM app_settings WHERE key = 'site_url'), 'https://chainff17.github.io/islamercado/')
$$;

CREATE OR REPLACE FUNCTION public.im_public_image(p_path text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_path IS NULL OR p_path = '' THEN NULL
    WHEN p_path ~* '^https?://' THEN p_path
    WHEN p_path LIKE '/seed/%' THEN rtrim(public.im_site_url(), '/') || p_path
    WHEN p_path LIKE './seed/%' THEN rtrim(public.im_site_url(), '/') || substr(p_path, 2)
    ELSE 'https://qkyffagepdpkfwodjwzc.supabase.co/storage/v1/object/public/listing-images/' || ltrim(p_path, '/')
  END
$$;

CREATE OR REPLACE FUNCTION public.im_price_text(p_price numeric, p_currency text, p_period text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE WHEN p_price = trunc(p_price) THEN to_char(p_price, 'FM999G999G999G990') ELSE to_char(p_price, 'FM999G999G999G990D00') END
         || ' ' || coalesce(p_currency, 'USD') || coalesce(' / ' || p_period, '')
$$;

-- Envía el aviso a la Edge Function (nunca rompe la operación que lo dispara)
CREATE OR REPLACE FUNCTION public.im_notify(p_payload jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_secret text;
BEGIN
  IF p_payload IS NULL THEN RETURN; END IF;
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'im_notify_secret' LIMIT 1;
  IF v_secret IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(
    url := 'https://qkyffagepdpkfwodjwzc.supabase.co/functions/v1/notify',
    body := p_payload,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-im-secret', v_secret),
    timeout_milliseconds := 10000
  );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'im_notify: %', SQLERRM;
END $$;
REVOKE ALL ON FUNCTION public.im_notify(jsonb) FROM PUBLIC, anon, authenticated;

-- Push a una lista de usuarios (solo si tienen algún dispositivo suscrito)
CREATE OR REPLACE FUNCTION public.im_push_payload(p_users uuid[], p_title text, p_body text, p_url text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_build_object(
    'subs', jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)),
    'title', left(p_title, 120),
    'body', left(coalesce(p_body, ''), 240),
    'url', p_url,
    'tag', p_url
  ) END
  FROM push_subscriptions WHERE user_id = ANY (p_users)
$$;
REVOKE ALL ON FUNCTION public.im_push_payload(uuid[], text, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.im_push(p_users uuid[], p_title text, p_body text, p_url text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v jsonb := public.im_push_payload(p_users, p_title, p_body, p_url);
BEGIN
  IF v IS NOT NULL THEN PERFORM public.im_notify(jsonb_build_object('push', v)); END IF;
END $$;
REVOKE ALL ON FUNCTION public.im_push(uuid[], text, text, text) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Mensajes, pedidos y preguntas
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_new_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_name text;
BEGIN
  SELECT coalesce(username, 'Alguien') INTO v_name FROM profiles WHERE id = NEW.sender_id;
  PERFORM public.im_push(ARRAY[NEW.receiver_id], 'Mensaje de ' || coalesce(v_name, 'Alguien'), NEW.body, '/mensajes/' || NEW.listing_id);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_notify_message ON public.messages;
CREATE TRIGGER trg_notify_message AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_message();

CREATE OR REPLACE FUNCTION public.notify_order_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_amount text := public.im_price_text(NEW.total, NEW.currency, NULL); v_ref text := '#' || upper(left(NEW.id::text, 8));
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.im_push(ARRAY[NEW.seller_id], '¡Tienes un pedido nuevo!',
      'Pedido ' || v_ref || ' de ' || v_amount || '. Acéptalo o recházalo en Mis ventas.', '/mis-ventas');
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'confirmed' THEN
      PERFORM public.im_push(ARRAY[NEW.buyer_id], 'El vendedor aceptó tu pedido', 'Pedido ' || v_ref || '. Te contactará para coordinar la entrega.', '/mis-compras');
    ELSIF NEW.status = 'shipped' THEN
      PERFORM public.im_push(ARRAY[NEW.buyer_id], 'Tu pedido va en camino', 'Pedido ' || v_ref || '. Cuando lo recibas, confírmalo en Mis compras.', '/mis-compras');
    ELSIF NEW.status = 'delivered' AND NEW.auto_closed THEN
      PERFORM public.im_push(ARRAY[NEW.seller_id], 'Pedido cerrado automáticamente', 'Pedido ' || v_ref || ': pasaron 7 días desde el envío.', '/mis-ventas');
    ELSIF NEW.status = 'delivered' THEN
      PERFORM public.im_push(ARRAY[NEW.seller_id], 'El comprador recibió su pedido', 'Pedido ' || v_ref || ' entregado. ¡Buena venta!', '/mis-ventas');
    ELSIF NEW.status = 'cancelled' AND auth.uid() = NEW.buyer_id THEN
      PERFORM public.im_push(ARRAY[NEW.seller_id], 'Un comprador canceló su pedido', 'Pedido ' || v_ref || ' cancelado.', '/mis-ventas');
    ELSIF NEW.status = 'cancelled' THEN
      PERFORM public.im_push(ARRAY[NEW.buyer_id], 'Tu pedido fue rechazado o cancelado', 'Pedido ' || v_ref || '. Escribe al vendedor si tienes dudas.', '/mis-compras');
    END IF;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_notify_order ON public.orders;
CREATE TRIGGER trg_notify_order AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.notify_order_change();

CREATE OR REPLACE FUNCTION public.notify_question()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_seller uuid; v_title text;
BEGIN
  SELECT seller_id, title INTO v_seller, v_title FROM listings WHERE id = NEW.listing_id;
  IF TG_OP = 'INSERT' THEN
    IF v_seller IS NOT NULL AND v_seller <> NEW.asker_id THEN
      PERFORM public.im_push(ARRAY[v_seller], 'Te hicieron una pregunta', coalesce(v_title, 'Tu anuncio') || ': ' || NEW.question, '/publicacion/' || NEW.listing_id);
    END IF;
  ELSIF OLD.answer IS NULL AND NEW.answer IS NOT NULL THEN
    PERFORM public.im_push(ARRAY[NEW.asker_id], 'Respondieron tu pregunta', coalesce(v_title, 'Anuncio') || ': ' || NEW.answer, '/publicacion/' || NEW.listing_id);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_notify_question ON public.questions;
CREATE TRIGGER trg_notify_question AFTER INSERT OR UPDATE OF answer ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.notify_question();

-- ---------------------------------------------------------------------------
-- Anuncio nuevo publicado: canal de Telegram + alertas de búsqueda
-- ---------------------------------------------------------------------------
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS announced_at timestamptz;
UPDATE public.listings l SET announced_at = l.created_at WHERE announced_at IS NULL AND public.listing_is_public(l);

-- Marca el momento en que el anuncio se vuelve público por primera vez (nadie puede tocarlo a mano)
CREATE OR REPLACE FUNCTION public.mark_listing_announced()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN NEW.announced_at := OLD.announced_at; ELSE NEW.announced_at := NULL; END IF;
  IF NEW.announced_at IS NULL AND public.listing_is_public(NEW) THEN NEW.announced_at := now(); END IF;
  RETURN NEW;
END $$;
-- «z»: se ejecuta después de los demás disparadores BEFORE (guard, plan, fechas)
DROP TRIGGER IF EXISTS trg_z_mark_announced ON public.listings;
CREATE TRIGGER trg_z_mark_announced BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.mark_listing_announced();

CREATE OR REPLACE FUNCTION public.announce_listing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_url text; v_price text; v_users uuid[]; v_push jsonb; v_cat text;
BEGIN
  IF NEW.announced_at IS NULL OR (TG_OP = 'UPDATE' AND OLD.announced_at IS NOT NULL) THEN RETURN NULL; END IF;
  v_url := rtrim(public.im_site_url(), '/') || '/#/publicacion/' || NEW.id;
  v_price := public.im_price_text(NEW.price_usd, NEW.currency, NEW.price_period);
  SELECT name INTO v_cat FROM categories WHERE id = NEW.category_id;

  -- Alertas que coinciden (máximo un aviso cada 15 minutos por alerta)
  WITH hits AS (
    UPDATE saved_searches s SET last_notified_at = now()
    WHERE s.user_id <> NEW.seller_id
      AND (s.last_notified_at IS NULL OR s.last_notified_at < now() - interval '15 minutes')
      AND public.listing_matches_search(NEW, s)
    RETURNING s.user_id
  )
  SELECT array_agg(DISTINCT user_id) INTO v_users FROM hits;
  IF v_users IS NOT NULL THEN
    v_push := public.im_push_payload(v_users, 'Nuevo anuncio para tu alerta', NEW.title || ' — ' || v_price || ' · ' || NEW.province, '/publicacion/' || NEW.id);
  END IF;

  PERFORM public.im_notify(jsonb_build_object(
    'push', v_push,
    'telegram', jsonb_build_object(
      'title', NEW.title,
      'price', v_price,
      'province', coalesce(NEW.city || ', ', '') || NEW.province,
      'category', v_cat,
      'url', v_url || '?ref=telegram',
      'photo', public.im_public_image(NEW.images[1])
    )
  ));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'announce_listing: %', SQLERRM;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_announce_listing ON public.listings;
CREATE TRIGGER trg_announce_listing AFTER INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.announce_listing();

-- Cuando un vendedor activa su plan, sus anuncios ya publicados se vuelven visibles: se anuncian
-- (como mucho los 5 más recientes, para no llenar el canal)
CREATE OR REPLACE FUNCTION public.announce_on_plan_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status <> 'active' OR (TG_OP = 'UPDATE' AND OLD.status = 'active') THEN RETURN NULL; END IF;
  PERFORM set_config('islamercado.skip_plan_check', 'on', true);
  UPDATE listings SET announced_at = NULL WHERE id IN (
    SELECT id FROM listings WHERE seller_id = NEW.user_id AND announced_at IS NULL AND status = 'active'
    ORDER BY created_at DESC LIMIT 5
  );
  PERFORM set_config('islamercado.skip_plan_check', 'off', true);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('islamercado.skip_plan_check', 'off', true);
  RAISE WARNING 'announce_on_plan_active: %', SQLERRM;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS trg_announce_on_plan ON public.seller_subscriptions;
CREATE TRIGGER trg_announce_on_plan AFTER INSERT OR UPDATE OF status ON public.seller_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.announce_on_plan_active();

-- Prueba de Telegram desde el panel de administración
CREATE OR REPLACE FUNCTION public.admin_telegram_test()
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_secret text; v_id bigint;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Solo el administrador'; END IF;
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'im_notify_secret' LIMIT 1;
  IF v_secret IS NULL THEN RAISE EXCEPTION 'Falta configurar el secreto de avisos'; END IF;
  SELECT net.http_post(
    url := 'https://qkyffagepdpkfwodjwzc.supabase.co/functions/v1/notify',
    body := '{"telegram_test": true}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-im-secret', v_secret)
  ) INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.admin_telegram_test() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_telegram_test() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_telegram_result(p_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r record; v_res jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Solo el administrador'; END IF;
  SELECT status_code, content::text AS content, error_msg INTO r FROM net._http_response WHERE id = p_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  BEGIN
    v_res := (r.content)::jsonb -> 'telegram_test';
  EXCEPTION WHEN OTHERS THEN
    v_res := to_jsonb(left(r.content, 300));
  END;
  RETURN jsonb_build_object('status', r.status_code, 'error', r.error_msg, 'result', v_res);
END $$;
REVOKE ALL ON FUNCTION public.admin_telegram_result(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_telegram_result(bigint) TO authenticated;
