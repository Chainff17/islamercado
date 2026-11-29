-- ════════════════════════════════════════════════════════════════════════
-- Número de usuario: 12 dígitos aleatorios, únicos para siempre e inmutables
-- ════════════════════════════════════════════════════════════════════════
-- · Se genera con aleatoriedad criptográfica (pgcrypto.gen_random_bytes).
-- · Nunca empieza por 0 (100000000000 – 999999999999 → 900 mil millones de opciones).
-- · Cada número emitido queda en user_number_registry (clave primaria) y NUNCA se borra:
--   aunque una cuenta se elimine, su número no se vuelve a dar a nadie.
-- · La reserva es atómica (INSERT … ON CONFLICT DO NOTHING): dos altas simultáneas
--   no pueden quedarse con el mismo número.
-- · No se puede cambiar: el trigger restaura el valor original en cualquier UPDATE.

CREATE TABLE IF NOT EXISTS public.user_number_registry (
  user_number text PRIMARY KEY CHECK (user_number ~ '^[1-9][0-9]{11}$'),
  issued_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_number_registry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_number_registry FROM PUBLIC, anon, authenticated;

-- Genera y RESERVA un número nuevo (nunca emitido antes)
CREATE OR REPLACE FUNCTION public.gen_user_number()
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_raw bigint;
  v_num text;
  v_got text;
BEGIN
  FOR i IN 1..50 LOOP
    v_raw := ('x' || encode(extensions.gen_random_bytes(8), 'hex'))::bit(64)::bigint;
    v_num := ((v_raw & 9223372036854775807) % 900000000000 + 100000000000)::text;
    INSERT INTO public.user_number_registry (user_number) VALUES (v_num)
    ON CONFLICT (user_number) DO NOTHING
    RETURNING user_number INTO v_got;
    IF v_got IS NOT NULL THEN
      RETURN v_got;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'No se pudo generar un número de usuario único';
END $$;
REVOKE ALL ON FUNCTION public.gen_user_number() FROM PUBLIC, anon, authenticated;

-- Columna en perfiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS user_number text;

-- Dar número a las cuentas que ya existen
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id FROM public.profiles WHERE user_number IS NULL ORDER BY created_at LOOP
    UPDATE public.profiles SET user_number = public.gen_user_number() WHERE id = r.id;
  END LOOP;
END $$;

ALTER TABLE public.profiles ALTER COLUMN user_number SET NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_user_number_key') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_user_number_key UNIQUE (user_number);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_user_number_format') THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_user_number_format CHECK (user_number ~ '^[1-9][0-9]{11}$');
  END IF;
END $$;

-- Asignar al crear, y que nunca cambie
CREATE OR REPLACE FUNCTION public.profile_user_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Siempre lo pone el servidor: se ignora cualquier valor enviado
    NEW.user_number := public.gen_user_number();
  ELSE
    NEW.user_number := OLD.user_number;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.profile_user_number() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_profile_user_number ON public.profiles;
CREATE TRIGGER trg_profile_user_number
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profile_user_number();

-- El admin puede buscar también por número de usuario (con o sin espacios)
DROP FUNCTION IF EXISTS public.admin_find_users(text);
CREATE FUNCTION public.admin_find_users(p_q text)
RETURNS TABLE(id uuid, username text, email text, plan_id text, user_number text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_q text := coalesce(btrim(p_q), '');
  v_digits text := regexp_replace(coalesce(p_q, ''), '[^0-9]', '', 'g');
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Solo el administrador'; END IF;
  RETURN QUERY
  SELECT p.id, p.username, u.email::text, public.active_plan_id(p.id), p.user_number
  FROM public.profiles p LEFT JOIN auth.users u ON u.id = p.id
  WHERE v_q = ''
     OR p.username ILIKE '%' || v_q || '%'
     OR u.email ILIKE '%' || v_q || '%'
     OR (length(v_digits) >= 4 AND p.user_number LIKE '%' || v_digits || '%')
  ORDER BY p.created_at DESC
  LIMIT 20;
END $$;
REVOKE ALL ON FUNCTION public.admin_find_users(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_find_users(text) TO authenticated;
