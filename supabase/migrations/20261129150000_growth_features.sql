-- ════════════════════════════════════════════════════════════════════════
-- Crecimiento: pedidos confirmados por ambas partes, subir anuncio, alertas de
-- búsqueda, invitaciones, estadísticas propias y tareas automáticas (pg_cron)
-- ════════════════════════════════════════════════════════════════════════

-- ───────────── 1) Pedidos: el vendedor envía, el comprador confirma que recibió ─────────────
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipped_at timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS auto_closed boolean NOT NULL DEFAULT false;
UPDATE public.orders SET shipped_at = updated_at WHERE status = 'shipped' AND shipped_at IS NULL;
UPDATE public.orders SET delivered_at = updated_at WHERE status = 'delivered' AND delivered_at IS NULL;

CREATE OR REPLACE FUNCTION public.update_order_status(p_order uuid, p_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_uid uuid := auth.uid(); o orders%ROWTYPE;
BEGIN
  SELECT * INTO o FROM orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido no encontrado'; END IF;
  IF o.status IN ('delivered','cancelled') THEN RAISE EXCEPTION 'El pedido ya está cerrado'; END IF;

  IF v_uid = o.seller_id THEN
    IF p_status = 'delivered' THEN
      RAISE EXCEPTION 'Solo el comprador puede confirmar que recibió el pedido. Márcalo como enviado y, si no lo confirma, se cerrará solo a los 7 días.' USING ERRCODE = 'P0001';
    ELSIF p_status = 'confirmed' THEN
      IF o.status <> 'pending' THEN RAISE EXCEPTION 'Este pedido ya fue confirmado.'; END IF;
    ELSIF p_status = 'shipped' THEN
      IF o.status NOT IN ('pending','confirmed') THEN RAISE EXCEPTION 'Este pedido ya fue enviado.'; END IF;
    ELSIF p_status = 'cancelled' THEN
      IF o.status = 'shipped' THEN RAISE EXCEPTION 'El pedido ya fue enviado: no se puede cancelar.'; END IF;
    ELSE
      RAISE EXCEPTION 'Estado no válido';
    END IF;
  ELSIF v_uid = o.buyer_id THEN
    IF p_status = 'cancelled' THEN
      IF o.status <> 'pending' THEN RAISE EXCEPTION 'Solo puedes cancelar pedidos que el vendedor aún no confirmó.'; END IF;
    ELSIF p_status = 'delivered' THEN
      IF o.status NOT IN ('confirmed','shipped') THEN RAISE EXCEPTION 'Espera a que el vendedor confirme el pedido.'; END IF;
    ELSE
      RAISE EXCEPTION 'Estado no válido';
    END IF;
  ELSE
    RAISE EXCEPTION 'No autorizado';
  END IF;

  UPDATE orders SET
    status = p_status,
    shipped_at = CASE WHEN p_status = 'shipped' THEN now() ELSE shipped_at END,
    delivered_at = CASE WHEN p_status = 'delivered' THEN now() ELSE delivered_at END
  WHERE id = p_order;

  IF p_status = 'cancelled' THEN
    PERFORM set_config('islamercado.skip_plan_check', 'on', true);
    UPDATE listings l SET stock = l.stock + oi.quantity, status = CASE WHEN l.status = 'sold' THEN 'active' ELSE l.status END
      FROM order_items oi WHERE oi.order_id = p_order AND l.id = oi.listing_id AND l.price_period IS NULL;
    PERFORM set_config('islamercado.skip_plan_check', 'off', true);
  END IF;
END $$;

-- Pedidos enviados que el comprador no confirmó en 7 días: se cierran como entregados
CREATE OR REPLACE FUNCTION public.close_stale_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n integer;
BEGIN
  UPDATE orders SET status = 'delivered', delivered_at = now(), auto_closed = true
  WHERE status = 'shipped' AND coalesce(shipped_at, updated_at) < now() - interval '7 days';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.close_stale_orders() FROM PUBLIC, anon, authenticated;

-- ───────────── 2) Subir anuncio (vuelve arriba en «Recientes») ─────────────
ALTER TABLE public.listings ADD COLUMN IF NOT EXISTS bumped_at timestamptz;
UPDATE public.listings SET bumped_at = created_at WHERE bumped_at IS NULL;
ALTER TABLE public.listings ALTER COLUMN bumped_at SET DEFAULT now();
ALTER TABLE public.listings ALTER COLUMN bumped_at SET NOT NULL;
CREATE INDEX IF NOT EXISTS listings_bumped_at_idx ON public.listings (bumped_at DESC) WHERE status = 'active';

-- Nadie puede cambiar bumped_at a mano: solo bump_listing()
CREATE OR REPLACE FUNCTION public.protect_bumped_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.bumped_at := now();
  ELSIF coalesce(current_setting('islamercado.bump', true), '') <> 'on' THEN
    NEW.bumped_at := OLD.bumped_at;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_b_protect_bump ON public.listings;
CREATE TRIGGER trg_b_protect_bump BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.protect_bumped_at();

-- Horas entre subidas según el plan
CREATE OR REPLACE FUNCTION public.bump_interval_hours(p_user uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE public.active_plan_id(p_user) WHEN 'tienda' THEN 24 WHEN 'negocio' THEN 48 ELSE 72 END
$$;

CREATE OR REPLACE FUNCTION public.bump_listing(p_listing uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_uid uuid := auth.uid(); l listings%ROWTYPE; v_hours int; v_next timestamptz;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Inicia sesión'; END IF;
  SELECT * INTO l FROM listings WHERE id = p_listing FOR UPDATE;
  IF NOT FOUND OR l.seller_id <> v_uid THEN RAISE EXCEPTION 'Anuncio no encontrado'; END IF;
  IF l.status <> 'active' OR l.moderation_status <> 'approved' OR l.blocked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Solo puedes subir anuncios activos y aprobados.' USING ERRCODE = 'P0001';
  END IF;
  IF public.active_plan_id(v_uid) IS NULL AND NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'Necesitas un plan activo para subir anuncios.' USING ERRCODE = 'P0001';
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
REVOKE ALL ON FUNCTION public.bump_listing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bump_listing(uuid) TO authenticated;

-- ───────────── 3) Alertas de búsqueda («Avísame cuando lo publiquen») ─────────────
CREATE TABLE IF NOT EXISTS public.saved_searches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  q text CHECK (q IS NULL OR char_length(q) <= 80),
  category_id integer REFERENCES public.categories(id) ON DELETE CASCADE,
  province text CHECK (province IS NULL OR char_length(province) <= 40),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  last_notified_at timestamptz,
  CHECK (coalesce(btrim(q), '') <> '' OR category_id IS NOT NULL OR province IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS saved_searches_user_idx ON public.saved_searches (user_id);
ALTER TABLE public.saved_searches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saved_searches_own ON public.saved_searches;
CREATE POLICY saved_searches_own ON public.saved_searches FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, DELETE ON public.saved_searches TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_saved_search()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.q := nullif(btrim(regexp_replace(coalesce(NEW.q, ''), '[<>"`%_\\]', '', 'g')), '');
  NEW.created_at := now();
  NEW.last_seen_at := now();
  NEW.last_notified_at := NULL;
  IF (SELECT count(*) FROM saved_searches WHERE user_id = NEW.user_id) >= 10 THEN
    RAISE EXCEPTION 'Puedes tener hasta 10 alertas. Borra alguna para crear otra.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM saved_searches WHERE user_id = NEW.user_id
             AND coalesce(q, '') = coalesce(NEW.q, '') AND category_id IS NOT DISTINCT FROM NEW.category_id
             AND province IS NOT DISTINCT FROM NEW.province) THEN
    RAISE EXCEPTION 'Ya tienes una alerta igual.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_saved_search ON public.saved_searches;
CREATE TRIGGER trg_guard_saved_search BEFORE INSERT ON public.saved_searches
  FOR EACH ROW EXECUTE FUNCTION public.guard_saved_search();

-- ¿Este anuncio coincide con la alerta?
CREATE OR REPLACE FUNCTION public.listing_matches_search(l public.listings, s public.saved_searches)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT (s.category_id IS NULL OR l.category_id = s.category_id)
     AND (s.province IS NULL OR l.province = s.province)
     AND (s.q IS NULL OR l.title ILIKE '%' || s.q || '%' OR l.description ILIKE '%' || s.q || '%')
$$;

CREATE OR REPLACE FUNCTION public.listing_is_public(l public.listings)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.status = 'active' AND l.moderation_status = 'approved' AND l.blocked_at IS NULL AND public.seller_is_active(l.seller_id)
$$;

-- Mis alertas con el número de anuncios nuevos desde la última vez que las miré
CREATE OR REPLACE FUNCTION public.my_search_alerts()
RETURNS TABLE(id uuid, q text, category_id integer, province text, created_at timestamptz, new_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id, s.q, s.category_id, s.province, s.created_at,
    (SELECT count(*) FROM listings l
      WHERE l.created_at > s.last_seen_at AND l.seller_id <> s.user_id
        AND public.listing_is_public(l) AND public.listing_matches_search(l, s))
  FROM saved_searches s
  WHERE s.user_id = auth.uid()
  ORDER BY s.created_at DESC
$$;
REVOKE ALL ON FUNCTION public.my_search_alerts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_search_alerts() TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_search_seen(p_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE saved_searches SET last_seen_at = now() WHERE id = p_id AND user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.mark_search_seen(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_search_seen(uuid) TO authenticated;

-- ───────────── 4) Invitaciones: un mes gratis por cada vendedor que pague su primer plan ─────────────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referred_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS profiles_referred_by_idx ON public.profiles (referred_by);

CREATE OR REPLACE FUNCTION public.protect_referred_by()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN NEW.referred_by := OLD.referred_by; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_protect_referred_by ON public.profiles;
CREATE TRIGGER trg_protect_referred_by BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_referred_by();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_inv text := regexp_replace(coalesce(NEW.raw_user_meta_data ->> 'invite', ''), '[^0-9]', '', 'g');
BEGIN
  INSERT INTO public.profiles (id, username, referred_by)
  VALUES (
    NEW.id,
    coalesce(nullif(btrim(NEW.raw_user_meta_data ->> 'username'), ''), split_part(NEW.email, '@', 1)),
    CASE WHEN v_inv ~ '^[1-9][0-9]{11}$' THEN (SELECT p.id FROM public.profiles p WHERE p.user_number = v_inv) END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;

CREATE TABLE IF NOT EXISTS public.referral_rewards (
  referred_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  referrer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subscription_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS referral_rewards_referrer_idx ON public.referral_rewards (referrer_id);
ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.referral_rewards FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.reward_referrer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_ref uuid; v_active uuid;
BEGIN
  IF NEW.status <> 'active' OR (TG_OP = 'UPDATE' AND OLD.status = 'active') THEN RETURN NEW; END IF;
  IF NEW.amount <= 0 OR NEW.payment_method = 'referido' THEN RETURN NEW; END IF;
  SELECT referred_by INTO v_ref FROM profiles WHERE id = NEW.user_id;
  IF v_ref IS NULL OR v_ref = NEW.user_id OR public.is_banned(v_ref) THEN RETURN NEW; END IF;
  INSERT INTO referral_rewards (referred_id, referrer_id, subscription_id) VALUES (NEW.user_id, v_ref, NEW.id)
  ON CONFLICT (referred_id) DO NOTHING;
  IF NOT FOUND THEN RETURN NEW; END IF;

  SELECT id INTO v_active FROM seller_subscriptions
    WHERE user_id = v_ref AND status = 'active' AND expires_at > now()
    ORDER BY expires_at DESC LIMIT 1;
  IF v_active IS NOT NULL THEN
    UPDATE seller_subscriptions SET expires_at = expires_at + interval '30 days',
      admin_note = left(coalesce(admin_note || ' · ', '') || '+1 mes gratis por invitar a un vendedor', 500)
    WHERE id = v_active;
  ELSE
    INSERT INTO seller_subscriptions (user_id, plan_id, months, amount, currency, payment_method, status, admin_note, starts_at, expires_at, reviewed_at)
    VALUES (v_ref, 'emprendedor', 1, 0, 'USD', 'referido', 'active', 'Mes gratis por invitar a un vendedor', now(), now() + interval '30 days', now());
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_reward_referrer ON public.seller_subscriptions;
CREATE TRIGGER trg_reward_referrer AFTER INSERT OR UPDATE OF status ON public.seller_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.reward_referrer();

CREATE OR REPLACE FUNCTION public.my_referrals()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'invited', (SELECT count(*) FROM profiles WHERE referred_by = auth.uid()),
    'rewarded', (SELECT count(*) FROM referral_rewards WHERE referrer_id = auth.uid())
  )
$$;
REVOKE ALL ON FUNCTION public.my_referrals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_referrals() TO authenticated;

-- ───────────── 5) Estadísticas propias (sin cookies ni datos personales) ─────────────
CREATE TABLE IF NOT EXISTS public.site_visits (
  id bigserial PRIMARY KEY,
  session_id text NOT NULL,
  path text,
  source text,
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'America/Havana')::date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS site_visits_day_idx ON public.site_visits (day);
CREATE INDEX IF NOT EXISTS site_visits_session_idx ON public.site_visits (session_id, day);
ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_visits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.track_visit(p_session text, p_path text, p_source text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_day date := (now() AT TIME ZONE 'America/Havana')::date;
BEGIN
  IF p_session IS NULL OR p_session !~ '^[a-z0-9]{8,40}$' THEN RETURN; END IF;
  IF (SELECT count(*) FROM site_visits WHERE session_id = p_session AND day = v_day) >= 300 THEN RETURN; END IF;
  INSERT INTO site_visits (session_id, path, source, day)
  VALUES (
    p_session,
    left(regexp_replace(coalesce(p_path, '/'), '[0-9a-f]{8}-[0-9a-f-]{27}', ':id', 'g'), 120),
    nullif(left(regexp_replace(lower(coalesce(p_source, '')), '[^a-z0-9._-]', '', 'g'), 40), ''),
    v_day
  );
END $$;
REVOKE ALL ON FUNCTION public.track_visit(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_visit(text, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_stats(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_from date := (now() AT TIME ZONE 'America/Havana')::date - greatest(1, least(p_days, 365)) + 1;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Solo el administrador'; END IF;
  RETURN jsonb_build_object(
    'days', (
      SELECT jsonb_agg(jsonb_build_object(
        'day', d::date,
        'visitors', (SELECT count(DISTINCT session_id) FROM site_visits v WHERE v.day = d::date),
        'pageviews', (SELECT count(*) FROM site_visits v WHERE v.day = d::date),
        'signups', (SELECT count(*) FROM auth.users u WHERE (u.created_at AT TIME ZONE 'America/Havana')::date = d::date),
        'listings', (SELECT count(*) FROM listings l WHERE (l.created_at AT TIME ZONE 'America/Havana')::date = d::date),
        'orders', (SELECT count(*) FROM orders o WHERE (o.created_at AT TIME ZONE 'America/Havana')::date = d::date)
      ) ORDER BY d)
      FROM generate_series(v_from, (now() AT TIME ZONE 'America/Havana')::date, interval '1 day') d
    ),
    'sources', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('source', src, 'visitors', n) ORDER BY n DESC), '[]'::jsonb)
      FROM (
        SELECT coalesce(first_src, 'directo') src, count(*) n FROM (
          SELECT DISTINCT ON (session_id) session_id, source first_src
          FROM site_visits WHERE day >= v_from ORDER BY session_id, (source IS NULL), created_at
        ) s GROUP BY 1 ORDER BY 2 DESC LIMIT 12
      ) t
    ),
    'pages', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('path', path, 'views', n) ORDER BY n DESC), '[]'::jsonb)
      FROM (SELECT path, count(*) n FROM site_visits WHERE day >= v_from GROUP BY 1 ORDER BY 2 DESC LIMIT 10) t
    ),
    'totals', jsonb_build_object(
      'users', (SELECT count(*) FROM auth.users),
      'listings_active', (SELECT count(*) FROM listings l WHERE public.listing_is_public(l)),
      'sellers_active', (SELECT count(DISTINCT user_id) FROM seller_subscriptions WHERE status = 'active' AND expires_at > now()),
      'orders_open', (SELECT count(*) FROM orders WHERE status IN ('pending','confirmed','shipped')),
      'alerts', (SELECT count(*) FROM saved_searches),
      'referrals', (SELECT count(*) FROM profiles WHERE referred_by IS NOT NULL)
    )
  );
END $$;
REVOKE ALL ON FUNCTION public.admin_stats(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_stats(integer) TO authenticated;

-- ───────────── 6) Tareas automáticas ─────────────
CREATE EXTENSION IF NOT EXISTS pg_cron;
DO $$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('im-close-stale-orders', 'im-purge-visits');
  PERFORM cron.schedule('im-close-stale-orders', '17 * * * *', 'SELECT public.close_stale_orders()');
  PERFORM cron.schedule('im-purge-visits', '40 4 * * *', $q$DELETE FROM public.site_visits WHERE day < current_date - 400$q$);
END $$;
