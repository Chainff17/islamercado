-- Índices para las claves foráneas que no tenían (acelera uniones y borrados en cascada
-- cuando crezcan las tablas). Las tablas son pequeñas: se crean sin CONCURRENTLY.
CREATE INDEX IF NOT EXISTS favorites_listing_id_idx            ON public.favorites (listing_id);
CREATE INDEX IF NOT EXISTS cart_items_listing_id_idx           ON public.cart_items (listing_id);
CREATE INDEX IF NOT EXISTS order_items_listing_id_idx          ON public.order_items (listing_id);
CREATE INDEX IF NOT EXISTS seller_subscriptions_plan_id_idx    ON public.seller_subscriptions (plan_id);
CREATE INDEX IF NOT EXISTS seller_subscriptions_reviewed_by_idx ON public.seller_subscriptions (reviewed_by);
CREATE INDEX IF NOT EXISTS user_bans_banned_by_idx             ON public.user_bans (banned_by);
CREATE INDEX IF NOT EXISTS admin_audit_admin_id_idx            ON public.admin_audit (admin_id);
CREATE INDEX IF NOT EXISTS reports_reported_user_id_idx        ON public.reports (reported_user_id);
CREATE INDEX IF NOT EXISTS reports_listing_id_idx              ON public.reports (listing_id);
CREATE INDEX IF NOT EXISTS reports_resolved_by_idx             ON public.reports (resolved_by);
CREATE INDEX IF NOT EXISTS listings_moderated_by_idx           ON public.listings (moderated_by);
