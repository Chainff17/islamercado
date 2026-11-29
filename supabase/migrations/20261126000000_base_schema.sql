-- =====================================================================
-- IslaMercado · Esquema base
-- Tablas originales (perfiles, categorías, anuncios, favoritos, mensajes,
-- reseñas) y bucket de fotos. En el proyecto antiguo ("chain") se crearon
-- antes de versionar las migraciones; este archivo las reconstruye para
-- poder levantar un proyecto nuevo desde cero aplicando, en orden:
--   20261126000000_base_schema.sql            (este archivo)
--   20261127000000_mercado_libre_cuba.sql
--   20261127213652_redesign_made_in_cuba_rentals.sql
--   20261127234404_seller_subscriptions.sql
--   20261128004524_security_moderation.sql
--   20261128120000_launch_hardening.sql
-- Idempotente.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- ── Perfiles ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text,
  phone text,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles FOR SELECT USING (true);
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Perfil automático al registrarse
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, coalesce(nullif(btrim(NEW.raw_user_meta_data ->> 'username'), ''), split_part(NEW.email, '@', 1)))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ── Categorías ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.categories (
  id integer PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  icon text NOT NULL DEFAULT ''
);
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS categories_select ON public.categories;
CREATE POLICY categories_select ON public.categories FOR SELECT USING (true);

INSERT INTO public.categories (id, icon, name, slug) VALUES
  (1, '🚗', 'Vehículos', 'vehiculos'),
  (2, '🏠', 'Inmuebles', 'inmuebles'),
  (3, '📱', 'Teléfonos', 'telefonia'),
  (4, '🎧', 'Electrónica y Audio', 'electronica'),
  (5, '💻', 'Computación', 'computacion'),
  (6, '🔌', 'Electrodomésticos', 'electrodomesticos'),
  (7, '☀️', 'Energía Solar', 'energia'),
  (8, '🛋️', 'Hogar y Muebles', 'hogar'),
  (9, '👕', 'Moda y Accesorios', 'moda'),
  (10, '⚽', 'Deportes y Bicicletas', 'deportes'),
  (11, '🎸', 'Música e Instrumentos', 'musica'),
  (12, '🐾', 'Mascotas', 'mascotas'),
  (13, '🧸', 'Artículos Infantiles', 'ninos'),
  (14, '🔧', 'Construcción y Herramientas', 'herramientas'),
  (15, '🌱', 'Agro y Jardín', 'agro'),
  (16, '🛠️', 'Servicios', 'servicios'),
  (17, '💼', 'Empleos', 'empleos'),
  (18, '📦', 'Otros', 'otros')
ON CONFLICT (id) DO NOTHING;

-- ── Anuncios ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id integer NOT NULL REFERENCES public.categories(id),
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description text,
  price_usd numeric NOT NULL DEFAULT 0 CHECK (price_usd >= 0),
  negotiable boolean NOT NULL DEFAULT false,
  condition text NOT NULL DEFAULT 'usado',
  province text NOT NULL,
  city text,
  images text[] NOT NULL DEFAULT '{}',
  phone text,
  status text NOT NULL DEFAULT 'active',
  views integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS listings_select ON public.listings;
CREATE POLICY listings_select ON public.listings FOR SELECT USING (status = 'active' OR auth.uid() = seller_id);
DROP POLICY IF EXISTS listings_insert_own ON public.listings;
CREATE POLICY listings_insert_own ON public.listings FOR INSERT TO authenticated WITH CHECK (auth.uid() = seller_id);
DROP POLICY IF EXISTS listings_update_own ON public.listings;
CREATE POLICY listings_update_own ON public.listings FOR UPDATE TO authenticated
  USING (auth.uid() = seller_id) WITH CHECK (auth.uid() = seller_id);
DROP POLICY IF EXISTS listings_delete_own ON public.listings;
CREATE POLICY listings_delete_own ON public.listings FOR DELETE TO authenticated USING (auth.uid() = seller_id);

-- Visitas (la migración de seguridad la reemplaza por una versión protegida)
CREATE OR REPLACE FUNCTION public.increment_listing_views(p_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.listings SET views = views + 1 WHERE id = p_id;
$$;

-- ── Favoritos ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.favorites (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS favorites_select_own ON public.favorites;
CREATE POLICY favorites_select_own ON public.favorites FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS favorites_insert_own ON public.favorites;
CREATE POLICY favorites_insert_own ON public.favorites FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS favorites_delete_own ON public.favorites;
CREATE POLICY favorites_delete_own ON public.favorites FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ── Mensajes ───────────────────────────────────────────────────────────
-- sender_id → profiles (la app lee el nombre del remitente con profiles(username));
-- receiver_id → auth.users, para que la relación con profiles no sea ambigua.
CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sender_id <> receiver_id)
);
CREATE INDEX IF NOT EXISTS idx_messages_receiver ON public.messages(receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_listing ON public.messages(listing_id, created_at);
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS messages_select_participants ON public.messages;
CREATE POLICY messages_select_participants ON public.messages FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);
DROP POLICY IF EXISTS messages_insert_sender ON public.messages;
CREATE POLICY messages_insert_sender ON public.messages FOR INSERT TO authenticated WITH CHECK (auth.uid() = sender_id);
DROP POLICY IF EXISTS messages_update_receiver ON public.messages;
CREATE POLICY messages_update_receiver ON public.messages FOR UPDATE TO authenticated
  USING (auth.uid() = receiver_id) WITH CHECK (auth.uid() = receiver_id);

-- ── Reseñas ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '' CHECK (char_length(comment) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (author_id, seller_id),
  CHECK (author_id <> seller_id)
);
CREATE INDEX IF NOT EXISTS idx_reviews_seller ON public.reviews(seller_id, created_at DESC);
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS reviews_select ON public.reviews;
CREATE POLICY reviews_select ON public.reviews FOR SELECT USING (true);
DROP POLICY IF EXISTS reviews_insert_author ON public.reviews;
CREATE POLICY reviews_insert_author ON public.reviews FOR INSERT TO authenticated WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS reviews_update_author ON public.reviews;
CREATE POLICY reviews_update_author ON public.reviews FOR UPDATE TO authenticated USING (auth.uid() = author_id) WITH CHECK (auth.uid() = author_id);
DROP POLICY IF EXISTS reviews_delete_author ON public.reviews;
CREATE POLICY reviews_delete_author ON public.reviews FOR DELETE TO authenticated USING (auth.uid() = author_id);

-- ── Permisos de la API ─────────────────────────────────────────────────
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.profiles, public.categories, public.listings, public.reviews TO anon, authenticated;
GRANT UPDATE (username, phone, avatar_url) ON public.profiles TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.listings TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.messages TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

-- ── Fotos de anuncios (bucket público) ─────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('listing-images', 'listing-images', true, 8388608, ARRAY['image/jpeg','image/png','image/webp','image/gif'])
ON CONFLICT (id) DO NOTHING;
DROP POLICY IF EXISTS listing_images_select ON storage.objects;
CREATE POLICY listing_images_select ON storage.objects FOR SELECT USING (bucket_id = 'listing-images');
DROP POLICY IF EXISTS listing_images_insert_own ON storage.objects;
CREATE POLICY listing_images_insert_own ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'listing-images' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS listing_images_update_own ON storage.objects;
CREATE POLICY listing_images_update_own ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'listing-images' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS listing_images_delete_own ON storage.objects;
CREATE POLICY listing_images_delete_own ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'listing-images' AND (storage.foldername(name))[1] = auth.uid()::text);
