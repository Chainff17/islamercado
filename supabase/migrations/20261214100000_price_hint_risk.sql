-- Precio sugerido (a partir de anuncios parecidos) y detector de riesgo
-- (estafas, precios absurdos, duplicados, teléfonos de otras cuentas).
-- Todo se calcula con los datos de IslaMercado: no usa ningún proveedor externo.

-- ── 1. Estadística de precios de anuncios parecidos ──────────────────────────
create or replace function public.im_price_stats(
  p_category int, p_title text, p_exclude uuid default null, p_period text default null
) returns table (n int, p25 numeric, med numeric, p75 numeric)
language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  v_lex text[];
  v_need int;
begin
  select array_agg(lexeme) into v_lex
    from (select lexeme from unnest(to_tsvector('spanish', public.im_norm(coalesce(p_title, ''))))
           where lexeme ~ '^[a-z0-9]+$' and (length(lexeme) >= 2 or lexeme ~ '^[0-9]+$')
           order by positions[1] limit 6) x;
  if coalesce(cardinality(v_lex), 0) = 0 or p_category is null then
    return query select 0, null::numeric, null::numeric, null::numeric;
    return;
  end if;
  v_need := least(2, cardinality(v_lex));

  return query
  with cand as (
    select distinct on (l.seller_id, public.im_norm(l.title)) l.price_ref
      from public.listings l
     where l.category_id = p_category
       and (p_exclude is null or l.id <> p_exclude)
       and l.price_ref > 0
       and coalesce(l.price_period, '') = coalesce(p_period, '')
       and l.blocked_at is null
       and l.moderation_status = 'approved'
       and l.updated_at > now() - interval '1 year'
       and not exists (select 1 from public.listing_risk r where r.listing_id = l.id and r.score >= 50)
       and (select count(*) from unnest(v_lex) w
             where to_tsvector('spanish', public.im_norm(l.title)) @@ w::tsquery) >= v_need
     order by l.seller_id, public.im_norm(l.title), l.updated_at desc
  )
  select count(*)::int,
         round((percentile_cont(0.25) within group (order by price_ref))::numeric, 2),
         round((percentile_cont(0.50) within group (order by price_ref))::numeric, 2),
         round((percentile_cont(0.75) within group (order by price_ref))::numeric, 2)
    from cand;
end $$;
revoke all on function public.im_price_stats(int, text, uuid, text) from public, anon, authenticated;

-- ── 2. RPC pública: precio sugerido + duplicados propios ────────────────────
create or replace function public.price_suggestion(
  p_category int, p_title text, p_currency text default 'USD',
  p_period text default null, p_exclude uuid default null
) returns jsonb
language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  s record;
  v_rate numeric := 1;
  v_cur text := case when p_currency in ('USD', 'CUP', 'MLC') then p_currency else 'USD' end;
  v_dups jsonb := '[]'::jsonb;
  v_uid uuid := auth.uid();
begin
  if length(coalesce(p_title, '')) < 3 then return jsonb_build_object('n', 0); end if;
  select * into s from public.im_price_stats(p_category, left(p_title, 120), p_exclude, nullif(p_period, ''));
  if v_cur = 'CUP' then v_rate := public.cup_rate(); end if;

  if v_uid is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'status', status)), '[]'::jsonb)
      into v_dups
      from (select id, title, status from public.listings
             where seller_id = v_uid and status <> 'sold'
               and (p_exclude is null or id <> p_exclude)
               and similarity(public.im_norm(title), public.im_norm(p_title)) >= 0.6
             order by similarity(public.im_norm(title), public.im_norm(p_title)) desc limit 3) d;
  end if;

  if coalesce(s.n, 0) < 3 then
    return jsonb_build_object('n', coalesce(s.n, 0), 'own_duplicates', v_dups);
  end if;
  return jsonb_build_object(
    'n', s.n, 'currency', v_cur,
    'low', round(s.p25 * v_rate, case when v_cur = 'CUP' then -1 else 0 end),
    'median', round(s.med * v_rate, case when v_cur = 'CUP' then -1 else 0 end),
    'high', round(s.p75 * v_rate, case when v_cur = 'CUP' then -1 else 0 end),
    'own_duplicates', v_dups
  );
end $$;
revoke all on function public.price_suggestion(int, text, text, text, uuid) from public;
grant execute on function public.price_suggestion(int, text, text, text, uuid) to anon, authenticated;

-- ── 3. Resultado del detector (solo lo ve el admin) ─────────────────────────
create table if not exists public.listing_risk (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  score smallint not null default 0,
  flags text[] not null default '{}',
  details jsonb not null default '{}'::jsonb,
  computed_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
alter table public.listing_risk enable row level security;
drop policy if exists listing_risk_admin_select on public.listing_risk;
create policy listing_risk_admin_select on public.listing_risk for select to authenticated using (public.is_admin());
drop policy if exists listing_risk_admin_update on public.listing_risk;
create policy listing_risk_admin_update on public.listing_risk for update to authenticated using (public.is_admin()) with check (public.is_admin());
create index if not exists idx_listing_risk_score on public.listing_risk (score desc, computed_at desc);
grant select, update on public.listing_risk to authenticated;

-- Frases típicas de estafa (texto ya normalizado: minúsculas, sin tildes)
create or replace function public.im_scam_patterns() returns text[]
language sql immutable as $$
  select array[
    'pago (por )?adelantado', 'pagar? (por )?adelantado', '\madelanto\M', 'pag(a|ar|e|ue) primero',
    'envi(a|ame|e|ar) (el )?dinero', 'deposito previo', 'transferencia (antes|primero|previa)',
    'western union', 'moneygram', 'remitly', '\mzelle primero',
    'bitcoin', '\musdt\M', 'cripto', 'binance',
    'gan(a|ar|e) dinero', 'dinero facil', 'trabaja desde (tu )?casa', 'inversion (segura|garantizada)',
    'ganancias? garantizad', 'duplica (tu|su) dinero',
    'codigo de verificacion', 'te (llegara|va a llegar) un codigo', 'mandame el codigo',
    'has ganado', 'premio', 'sorteo'
  ]
$$;

-- ── 4. Cálculo del riesgo de un anuncio ─────────────────────────────────────
create or replace function public.im_listing_risk(l public.listings) returns jsonb
language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  v_text text := public.im_norm(coalesce(l.title, '') || ' ' || coalesce(l.description, ''));
  v_score int := 0;
  v_flags text[] := '{}';
  v_det jsonb := '{}'::jsonb;
  s record;
  v_hits text[];
  v_dup record;
  v_digits text := right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 8);
  v_n int;
begin
  -- Precio muy por debajo de lo habitual (no aplica a servicios ni empleos)
  if l.price_ref > 0 and l.category_id not in (16, 17) then
    select * into s from public.im_price_stats(l.category_id, l.title, l.id, l.price_period);
    if s.n >= 4 and l.price_ref < s.med * 0.35 then
      v_score := v_score + 40; v_flags := array_append(v_flags, 'precio_muy_bajo');
    elsif s.n >= 4 and l.price_ref < s.med * 0.5 then
      v_score := v_score + 20; v_flags := array_append(v_flags, 'precio_bajo');
    end if;
    if s.n >= 4 then
      v_det := v_det || jsonb_build_object('price', jsonb_build_object('n', s.n, 'median', s.med, 'low', s.p25, 'high', s.p75, 'listing', l.price_ref));
    end if;
  end if;

  -- Frases de estafa
  select array_agg(p) into v_hits from unnest(public.im_scam_patterns()) p where v_text ~ p;
  if v_hits is not null then
    v_score := v_score + least(50, 25 * cardinality(v_hits));
    v_flags := array_append(v_flags, 'frases_estafa');
    v_det := v_det || jsonb_build_object('phrases', to_jsonb(v_hits));
  end if;

  -- Enlaces externos
  if v_text ~ '(https?:|www\.|wa\.me|t\.me/|bit\.ly)' then
    v_score := v_score + 10; v_flags := array_append(v_flags, 'enlace_externo');
  end if;

  -- Duplicado del mismo vendedor
  select id, title into v_dup from public.listings
   where seller_id = l.seller_id and id <> l.id and status <> 'sold' and category_id = l.category_id
     and similarity(public.im_norm(title), public.im_norm(l.title)) >= 0.8
   limit 1;
  if found then
    v_score := v_score + 15; v_flags := array_append(v_flags, 'duplicado_propio');
    v_det := v_det || jsonb_build_object('own_duplicate', jsonb_build_object('id', v_dup.id, 'title', v_dup.title));
  end if;

  -- Texto copiado de otro vendedor (típico de estafas con fotos/textos robados)
  if length(coalesce(l.description, '')) >= 60 then
    select id, title into v_dup from public.listings
     where seller_id <> l.seller_id and id <> l.id
       and length(coalesce(description, '')) >= 60
       and similarity(public.im_norm(left(description, 300)), public.im_norm(left(l.description, 300))) >= 0.85
     limit 1;
    if found then
      v_score := v_score + 40; v_flags := array_append(v_flags, 'copiado_de_otro');
      v_det := v_det || jsonb_build_object('copied_from', jsonb_build_object('id', v_dup.id, 'title', v_dup.title));
    end if;
  end if;

  -- Teléfono usado por otra cuenta
  if length(v_digits) = 8 then
    select count(distinct uid) into v_n from (
      select seller_id as uid from public.listings
       where seller_id <> l.seller_id and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 8) = v_digits
      union
      select id from public.profiles
       where id <> l.seller_id and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 8) = v_digits
    ) u;
    if v_n > 0 then
      v_score := v_score + 30; v_flags := array_append(v_flags, 'telefono_de_otra_cuenta');
      v_det := v_det || jsonb_build_object('phone_accounts', v_n);
    end if;
  end if;

  -- Cuenta nueva (solo suma si ya hay otra señal)
  if v_score > 0 and public.account_is_new(l.seller_id) then
    v_score := v_score + 10; v_flags := array_append(v_flags, 'cuenta_nueva');
  end if;

  return jsonb_build_object('score', least(v_score, 100), 'flags', to_jsonb(v_flags), 'details', v_det);
end $$;
revoke all on function public.im_listing_risk(public.listings) from public, anon, authenticated;

-- ── 5. Triggers: calcular al publicar/editar y mandar a revisión si es alto ──
create or replace function public.listing_risk_before() returns trigger
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  r jsonb;
begin
  if current_setting('islamercado.skip_plan_check', true) = 'on' then return new; end if;
  if tg_op = 'UPDATE' and not (
       new.title is distinct from old.title or new.description is distinct from old.description
    or new.price_ref is distinct from old.price_ref or new.phone is distinct from old.phone
    or new.category_id is distinct from old.category_id or new.price_period is distinct from old.price_period) then
    return new;
  end if;
  begin
    r := public.im_listing_risk(new);
  exception when others then
    raise warning 'listing_risk: %', sqlerrm;
    return new;
  end;
  perform set_config('im.listing_risk', jsonb_build_object('id', new.id, 'r', r)::text, true);
  if (r->>'score')::int >= 50 and auth.uid() is not null and not public.is_admin()
     and new.moderation_status = 'approved' then
    new.moderation_status := 'pending';
    new.submitted_at := now();
    new.moderated_at := null;
    new.moderated_by := null;
    new.moderation_note := 'Revisión automática de seguridad';
  end if;
  return new;
end $$;

create or replace function public.listing_risk_after() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  v := nullif(current_setting('im.listing_risk', true), '')::jsonb;
  if v is null or (v->>'id')::uuid <> new.id then return null; end if;
  perform set_config('im.listing_risk', '', true);
  if (v#>>'{r,score}')::int = 0 then
    delete from public.listing_risk where listing_id = new.id;
  else
    insert into public.listing_risk (listing_id, score, flags, details, computed_at, reviewed_at, reviewed_by)
    values (new.id, (v#>>'{r,score}')::int,
            array(select jsonb_array_elements_text(v#>'{r,flags}')), v#>'{r,details}', now(), null, null)
    on conflict (listing_id) do update
      set score = excluded.score, flags = excluded.flags, details = excluded.details,
          computed_at = now(), reviewed_at = null, reviewed_by = null;
  end if;
  return null;
exception when others then
  raise warning 'listing_risk_after: %', sqlerrm;
  return null;
end $$;

drop trigger if exists trg_e_listing_risk on public.listings;
create trigger trg_e_listing_risk before insert or update on public.listings
  for each row execute function public.listing_risk_before();
drop trigger if exists trg_listing_risk_store on public.listings;
create trigger trg_listing_risk_store after insert or update on public.listings
  for each row execute function public.listing_risk_after();

-- Calcular para los anuncios que ya existan
insert into public.listing_risk (listing_id, score, flags, details)
select l.id, (r->>'score')::int, array(select jsonb_array_elements_text(r->'flags')), r->'details'
  from public.listings l, lateral (select public.im_listing_risk(l) as r) x
 where (r->>'score')::int > 0
on conflict (listing_id) do nothing;
