-- ══════════════════════════════════════════════════════════════════
-- Plan gratis «Vecino», tasa CUP dinámica y enlaces sin «#»
--   1) Plan «Vecino» (0 USD): 3 anuncios, 3 fotos, sin destacados ni «subir».
--      Quien no tiene plan de pago (o se le venció) queda en Vecino:
--      sus anuncios siguen visibles hasta el límite; el resto se pausa solo.
--   2) price_ref (orden/filtro entre monedas) usa la tasa de app_settings.cup_rate
--      y se recalcula cuando el administrador cambia la tasa.
--   3) Los enlaces de Telegram apuntan a /publicacion/<id> (la web ya no usa «#/»).
-- ══════════════════════════════════════════════════════════════════

-- 1) Plan gratis ------------------------------------------------------
INSERT INTO public.subscription_plans (id, name, tagline, price_usd, max_listings, max_photos, max_featured, badge, stats, perks, highlight, sort, active)
VALUES (
  'vecino', 'Vecino', 'Para vender lo que ya no usas, sin pagar nada', 0, 3, 3, 0, NULL, false,
  ARRAY['Hasta 3 anuncios activos', '3 fotos por anuncio', 'Ventas con carrito y pedidos', 'Contacto por WhatsApp y mensajes'],
  false, 0, true
)
ON CONFLICT (id) DO NOTHING;

/** Plan gratuito vigente (NULL si el administrador lo desactiva). */
CREATE OR REPLACE FUNCTION public.free_plan_id()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.subscription_plans WHERE active AND price_usd = 0 ORDER BY sort LIMIT 1
$$;

/** Plan que manda en los límites: el de pago si lo tiene; si no, el gratuito. */
CREATE OR REPLACE FUNCTION public.effective_plan_id(p_uid uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(public.active_plan_id(p_uid), public.free_plan_id())
$$;

-- Con plan gratis, cualquier cuenta no suspendida puede tener anuncios públicos
CREATE OR REPLACE FUNCTION public.seller_is_active(p_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT public.is_banned(p_uid) AND (public.has_admin_role(p_uid) OR public.effective_plan_id(p_uid) IS NOT NULL);
$$;

CREATE OR REPLACE FUNCTION public.enforce_seller_plan()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_plan public.subscription_plans%ROWTYPE;
  v_plan_id text;
  v_count int;
  v_photos int := coalesce(array_length(NEW.images, 1), 0);
BEGIN
  IF current_setting('islamercado.skip_plan_check', true) = 'on' THEN RETURN NEW; END IF;
  IF auth.uid() IS NULL OR auth.uid() <> NEW.seller_id THEN RETURN NEW; END IF;
  IF public.is_admin(NEW.seller_id) THEN RETURN NEW; END IF;
  IF NEW.status <> 'active' THEN RETURN NEW; END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'active'
     AND NEW.images IS NOT DISTINCT FROM OLD.images
     AND NOT (NEW.featured AND NOT OLD.featured) THEN
    RETURN NEW;
  END IF;

  v_plan_id := public.effective_plan_id(NEW.seller_id);
  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Necesitas un plan de vendedor activo para publicar. Elige uno en «Planes».' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_plan FROM public.subscription_plans WHERE id = v_plan_id;

  IF TG_OP = 'INSERT' OR OLD.status <> 'active' THEN
    IF v_plan.max_listings IS NOT NULL THEN
      SELECT count(*) INTO v_count FROM public.listings WHERE seller_id = NEW.seller_id AND status = 'active' AND id <> NEW.id;
      IF v_count >= v_plan.max_listings THEN
        IF v_plan.price_usd = 0 THEN
          RAISE EXCEPTION 'El plan gratis % permite % anuncios activos. Pausa alguno o elige un plan de pago (desde 5 USD/mes).', v_plan.name, v_plan.max_listings USING ERRCODE = 'P0001';
        END IF;
        RAISE EXCEPTION 'Tu plan % permite % anuncios activos. Pausa alguno o mejora tu plan.', v_plan.name, v_plan.max_listings USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;

  IF v_photos > v_plan.max_photos AND (TG_OP = 'INSERT' OR NEW.images IS DISTINCT FROM OLD.images) THEN
    RAISE EXCEPTION 'Tu plan % permite % fotos por anuncio.', v_plan.name, v_plan.max_photos USING ERRCODE = 'P0001';
  END IF;

  IF NEW.featured AND (TG_OP = 'INSERT' OR NOT OLD.featured OR OLD.status <> 'active') THEN
    SELECT count(*) INTO v_count FROM public.listings WHERE seller_id = NEW.seller_id AND status = 'active' AND featured AND id <> NEW.id;
    IF v_count >= v_plan.max_featured THEN
      IF v_plan.max_featured = 0 THEN
        RAISE EXCEPTION 'Tu plan % no incluye anuncios destacados.', v_plan.name USING ERRCODE = 'P0001';
      END IF;
      RAISE EXCEPTION 'Tu plan % permite % anuncios destacados a la vez.', v_plan.name, v_plan.max_featured USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END; $$;

-- Los planes gratuitos no se compran
CREATE OR REPLACE FUNCTION public.subscription_price(p_plan text, p_months integer, p_currency text)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_price numeric; v_disc numeric;
BEGIN
  SELECT price_usd INTO v_price FROM public.subscription_plans WHERE id = p_plan AND active;
  IF v_price IS NULL OR v_price <= 0 THEN RAISE EXCEPTION 'Plan no disponible'; END IF;
  v_disc := CASE p_months WHEN 1 THEN 0 WHEN 3 THEN 0.10 WHEN 6 THEN 0.15 WHEN 12 THEN 0.25 ELSE NULL END;
  IF v_disc IS NULL THEN RAISE EXCEPTION 'Duración no válida'; END IF;
  v_price := round(v_price * p_months * (1 - v_disc), 2);
  IF p_currency = 'CUP' THEN
    RETURN round(v_price * public.cup_rate());
  ELSIF p_currency IN ('USD','MLC') THEN
    RETURN v_price;
  END IF;
  RAISE EXCEPTION 'Moneda no válida';
END; $$;

-- «Subir anuncio» sigue siendo un beneficio de los planes de pago
CREATE OR REPLACE FUNCTION public.bump_listing(p_listing uuid)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); l listings%ROWTYPE; v_hours int; v_next timestamptz;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Inicia sesión'; END IF;
  SELECT * INTO l FROM listings WHERE id = p_listing FOR UPDATE;
  IF NOT FOUND OR l.seller_id <> v_uid THEN RAISE EXCEPTION 'Anuncio no encontrado'; END IF;
  IF l.status <> 'active' OR l.moderation_status <> 'approved' OR l.blocked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Solo puedes subir anuncios activos y aprobados.' USING ERRCODE = 'P0001';
  END IF;
  IF public.active_plan_id(v_uid) IS NULL AND NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'Subir anuncios está incluido en los planes de pago (desde 5 USD/mes).' USING ERRCODE = 'P0001';
  END IF;
  v_hours := public.bump_interval_hours(v_uid);
  v_next := l.bumped_at + make_interval(hours => v_hours);
  IF v_next > now() THEN
    RAISE EXCEPTION 'Podrás volver a subir este anuncio el % (cada % horas con tu plan).',
      to_char(v_next AT TIME ZONE 'America/Havana', 'DD/MM "a las" HH24:MI'), v_hours USING ERRCODE = 'P0001';
  END IF;
  PERFORM set_config('islamercado.bump', 'on', true);
  UPDATE listings SET bumped_at = now() WHERE id = p_listing;
  PERFORM set_config('islamercado.bump', 'off', true);
  RETURN now() + make_interval(hours => v_hours);
END $$;

/**
 * Quien ya no tiene plan de pago queda en el plan gratis: se quitan los destacados
 * y se pausan los anuncios que pasan del límite (se quedan los subidos más recientemente).
 * No se borra nada: el vendedor los reactiva cuando quiera.
 */
CREATE OR REPLACE FUNCTION public.enforce_free_plan_limits()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_free public.subscription_plans%ROWTYPE; v_n int := 0;
BEGIN
  PERFORM set_config('islamercado.skip_plan_check', 'on', true);
  UPDATE public.listings l SET featured = false
   WHERE l.featured AND public.active_plan_id(l.seller_id) IS NULL AND NOT public.has_admin_role(l.seller_id);

  SELECT * INTO v_free FROM public.subscription_plans WHERE id = public.free_plan_id();
  IF v_free.id IS NOT NULL AND v_free.max_listings IS NOT NULL THEN
    WITH ranked AS (
      SELECT l.id, row_number() OVER (PARTITION BY l.seller_id ORDER BY l.bumped_at DESC NULLS LAST, l.created_at DESC) AS rn
      FROM public.listings l
      WHERE l.status = 'active' AND public.active_plan_id(l.seller_id) IS NULL AND NOT public.has_admin_role(l.seller_id)
    )
    UPDATE public.listings l SET status = 'paused' FROM ranked r WHERE r.id = l.id AND r.rn > v_free.max_listings;
    GET DIAGNOSTICS v_n = ROW_COUNT;
  END IF;
  PERFORM set_config('islamercado.skip_plan_check', 'off', true);
  RETURN v_n;
END $$;
REVOKE ALL ON FUNCTION public.enforce_free_plan_limits() FROM PUBLIC, anon, authenticated;

DO $$ BEGIN
  PERFORM cron.unschedule('im-free-plan-limits') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'im-free-plan-limits');
  PERFORM cron.schedule('im-free-plan-limits', '23 * * * *', 'SELECT public.enforce_free_plan_limits()');
END $$;

-- 2) Tasa CUP dinámica ---------------------------------------------------
CREATE OR REPLACE FUNCTION public.cup_rate()
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(
    (SELECT CASE WHEN btrim(value) ~ '^[0-9]+(\.[0-9]+)?$' AND btrim(value)::numeric > 0 THEN btrim(value)::numeric END
       FROM public.app_settings WHERE key = 'cup_rate'),
    360)
$$;

ALTER TABLE public.listings ALTER COLUMN price_ref DROP EXPRESSION IF EXISTS;
COMMENT ON COLUMN public.listings.price_ref IS 'Precio de referencia en USD (tasa CUP de app_settings, 1 MLC = 1 USD) para ordenar y filtrar entre monedas';

CREATE OR REPLACE FUNCTION public.set_price_ref()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.price_ref := CASE WHEN NEW.currency = 'CUP' THEN round(NEW.price_usd / public.cup_rate(), 2) ELSE NEW.price_usd END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_price_ref ON public.listings;
CREATE TRIGGER trg_c_price_ref BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.set_price_ref();

-- La fecha de «actualizada» solo cambia si cambia el valor (el panel guarda todo junto)
CREATE OR REPLACE FUNCTION public.keep_setting_date()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.value IS NOT DISTINCT FROM OLD.value THEN NEW.updated_at := OLD.updated_at; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_keep_setting_date ON public.app_settings;
CREATE TRIGGER trg_keep_setting_date BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.keep_setting_date();

CREATE OR REPLACE FUNCTION public.on_cup_rate_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.key = 'cup_rate' AND (TG_OP = 'INSERT' OR NEW.value IS DISTINCT FROM OLD.value) THEN
    PERFORM set_config('islamercado.skip_plan_check', 'on', true);
    UPDATE public.listings SET price_ref = NULL WHERE currency = 'CUP';  -- el trigger lo recalcula
    PERFORM set_config('islamercado.skip_plan_check', 'off', true);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_cup_rate_change ON public.app_settings;
CREATE TRIGGER trg_cup_rate_change AFTER INSERT OR UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.on_cup_rate_change();

UPDATE public.listings SET price_ref = NULL WHERE currency = 'CUP';

-- 3) Enlaces de Telegram sin «#/» -----------------------------------------
DO $$
DECLARE v_def text;
BEGIN
  SELECT pg_get_functiondef('public.announce_listing'::regproc) INTO v_def;
  IF position('/#/publicacion/' IN v_def) > 0 THEN
    EXECUTE replace(v_def, '/#/publicacion/', '/publicacion/');
  END IF;
END $$;

-- 4) Estadísticas: vendedores en el plan gratis -----------------------------
CREATE OR REPLACE FUNCTION public.admin_free_sellers()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE WHEN public.is_admin() THEN
    (SELECT count(DISTINCT l.seller_id)::int FROM public.listings l
      WHERE l.status = 'active' AND public.active_plan_id(l.seller_id) IS NULL AND NOT public.has_admin_role(l.seller_id))
  END
$$;
