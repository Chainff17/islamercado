-- ============================================================================
-- Búsqueda inteligente + datos por categoría + permutas
--  · listings.attributes (jsonb): marca, año, km, cuartos, talla… según la categoría
--  · listings.permuta: el vendedor acepta permuta (casas, carros, lo que sea)
--  · search_text / search_doc: texto normalizado (sin tildes) + índice de texto en español
--  · search_synonyms: palabras cubanas y sinónimos (refri → refrigerador, máquina → carro…)
--  · search_listings(q): búsqueda con raíces, prefijos, sinónimos y tolerancia a faltas
--  · search_suggest(q): sugerencias mientras se escribe y «¿quisiste decir…?»
--  · log_search / admin_search_stats: lo más buscado y lo que se busca sin resultados
-- ============================================================================

create extension if not exists unaccent with schema extensions;

-- Minúsculas y sin tildes (la ñ también pasa a n: «año» = «ano», igual en texto y búsqueda)
create or replace function public.im_norm(t text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, '')))
$$;

-- ───────────────────────── Columnas nuevas ─────────────────────────
alter table public.listings
  add column if not exists attributes jsonb not null default '{}'::jsonb,
  add column if not exists permuta boolean not null default false,
  add column if not exists search_text text,
  add column if not exists search_doc tsvector;

alter table public.listings drop constraint if exists listings_attributes_check;
alter table public.listings
  add constraint listings_attributes_check
  check (jsonb_typeof(attributes) = 'object' and pg_column_size(attributes) < 4000);

-- ───────────────────────── Texto de búsqueda ─────────────────────────
create or replace function public.set_listing_search()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_cat text;
  v_attrs text;
begin
  select name into v_cat from public.categories where id = new.category_id;
  select string_agg(value, ' ') into v_attrs
    from jsonb_each_text(coalesce(new.attributes, '{}'::jsonb))
   where length(value) <= 80;
  new.search_text := public.im_norm(concat_ws(' ',
    new.title, v_cat, v_attrs, new.city, new.province,
    case when new.permuta then 'permuta' end,
    left(new.description, 2000)));
  new.search_doc :=
    setweight(to_tsvector('spanish', public.im_norm(new.title)), 'A') ||
    setweight(to_tsvector('spanish', public.im_norm(concat_ws(' ', v_cat, v_attrs, case when new.permuta then 'permuta' end))), 'B') ||
    setweight(to_tsvector('spanish', public.im_norm(concat_ws(' ', new.city, new.province))), 'C') ||
    setweight(to_tsvector('spanish', public.im_norm(left(new.description, 2000))), 'D');
  return new;
end;
$$;

drop trigger if exists trg_d_listing_search on public.listings;
create trigger trg_d_listing_search
  before insert or update of title, description, category_id, attributes, city, province, permuta
  on public.listings
  for each row execute function public.set_listing_search();

-- Rellenar lo existente (dispara el trigger)
update public.listings set title = title;

create index if not exists idx_listings_search_doc on public.listings using gin (search_doc);
create index if not exists idx_listings_search_trgm on public.listings using gin (search_text extensions.gin_trgm_ops);
create index if not exists idx_listings_attributes on public.listings using gin (attributes jsonb_path_ops);
create index if not exists idx_listings_permuta on public.listings (permuta) where permuta;

-- ───────────────────────── Sinónimos ─────────────────────────
create table if not exists public.search_synonyms (
  term text primary key check (term = public.im_norm(term) and length(term) between 2 and 40),
  alts text[] not null default '{}'
);
alter table public.search_synonyms enable row level security;
drop policy if exists search_synonyms_read on public.search_synonyms;
create policy search_synonyms_read on public.search_synonyms for select using (true);
drop policy if exists search_synonyms_admin on public.search_synonyms;
create policy search_synonyms_admin on public.search_synonyms for all using (public.is_admin()) with check (public.is_admin());

insert into public.search_synonyms (term, alts) values
  ('refri', '{refrigerador,nevera,frio}'),
  ('nevera', '{refrigerador,refri,frio}'),
  ('frio', '{refrigerador,nevera}'),
  ('refrigerador', '{nevera,refri,frio}'),
  ('frizer', '{congelador,freezer}'),
  ('freezer', '{congelador,frizer}'),
  ('congelador', '{freezer,frizer}'),
  ('cel', '{celular,telefono,movil}'),
  ('celular', '{telefono,movil,cel}'),
  ('movil', '{celular,telefono}'),
  ('telefono', '{celular,movil}'),
  ('carro', '{auto,automovil,coche,maquina}'),
  ('auto', '{carro,automovil,coche}'),
  ('coche', '{carro,auto}'),
  ('maquina', '{carro,auto,almendron}'),
  ('almendron', '{carro,maquina}'),
  ('moto', '{motocicleta,motor}'),
  ('motor', '{moto,motocicleta}'),
  ('motorina', '{moto electrica,scooter}'),
  ('scooter', '{motorina}'),
  ('bici', '{bicicleta,ciclo}'),
  ('ciclo', '{bicicleta,bici}'),
  ('bicicleta', '{bici,ciclo}'),
  ('triciclo', '{bicitaxi}'),
  ('laptop', '{portatil,notebook}'),
  ('portatil', '{laptop,notebook}'),
  ('notebook', '{laptop,portatil}'),
  ('pc', '{computadora,ordenador}'),
  ('compu', '{computadora,laptop}'),
  ('computadora', '{pc,ordenador}'),
  ('tele', '{televisor,tv}'),
  ('tv', '{televisor,tele}'),
  ('televisor', '{tv,tele}'),
  ('split', '{aire acondicionado}'),
  ('aire', '{aire acondicionado,split}'),
  ('renta', '{alquiler,arriendo}'),
  ('alquiler', '{renta}'),
  ('casa', '{vivienda}'),
  ('apto', '{apartamento}'),
  ('apartamento', '{apto}'),
  ('cuarto', '{habitacion}'),
  ('habitacion', '{cuarto}'),
  ('planta', '{planta electrica,generador}'),
  ('generador', '{planta electrica,planta}'),
  ('panel', '{panel solar}'),
  ('inversor', '{inverter}'),
  ('inverter', '{inversor}'),
  ('ecoflow', '{estacion de energia,bateria}'),
  ('arrocera', '{olla arrocera,olla}'),
  ('olla', '{olla reina,arrocera}'),
  ('tenis', '{zapatillas,zapatos deportivos}'),
  ('zapatillas', '{tenis}'),
  ('pulover', '{camiseta,pullover,playera}'),
  ('camiseta', '{pulover}'),
  ('jaba', '{bolsa}'),
  ('fosforera', '{encendedor}'),
  ('bocina', '{altavoz,parlante,speaker}'),
  ('parlante', '{bocina,altavoz}'),
  ('audifonos', '{auriculares,airpods,headphones}'),
  ('auriculares', '{audifonos}'),
  ('play', '{playstation,consola}'),
  ('ps', '{playstation}'),
  ('consola', '{playstation,xbox,nintendo}'),
  ('cake', '{pastel,torta,ke}'),
  ('ke', '{cake,pastel}'),
  ('pastel', '{cake,torta}'),
  ('trabajo', '{empleo}'),
  ('empleo', '{trabajo}'),
  ('cachorro', '{perro}'),
  ('perro', '{cachorro}'),
  ('gato', '{gatico}'),
  ('guagua', '{omnibus,autobus}'),
  ('gomas', '{neumaticos,llantas}'),
  ('neumaticos', '{gomas,llantas}'),
  ('llantas', '{gomas,neumaticos}'),
  ('batidora', '{licuadora}'),
  ('licuadora', '{batidora}'),
  ('ventilador', '{abanico}'),
  ('abanico', '{ventilador}'),
  ('colchon', '{cama}'),
  ('juego de sala', '{sofa,muebles}'),
  ('sofa', '{muebles,juego de sala}')
on conflict (term) do update set alts = excluded.alts;

-- ───────────────────────── Búsqueda ─────────────────────────
-- Devuelve anuncios (con RLS del usuario) ordenados por relevancia. El cliente añade
-- filtros (estado, categoría, provincia, precio…) y paginación sobre el resultado.
create or replace function public.search_tsquery(p_q text)
returns tsquery
language plpgsql
stable
set search_path = public
as $$
declare
  v_words text[];
  v_tsq tsquery;
  w text;
  part tsquery;
  alt text;
begin
  v_words := array_remove(regexp_split_to_array(trim(regexp_replace(public.im_norm(p_q), '[^a-z0-9]+', ' ', 'g')), ' '), '');
  if coalesce(array_length(v_words, 1), 0) = 0 then
    return null;
  end if;
  foreach w in array v_words[1:6] loop
    continue when length(w) < 2 and w !~ '^[0-9]$';
    part := to_tsquery('spanish', w || ':*');
    for alt in
      select unnest(alts) from public.search_synonyms where term = w
      union
      select term from public.search_synonyms where w = any (alts)
    loop
      part := part || phraseto_tsquery('spanish', alt);
    end loop;
    -- Frases de dos palabras («aire acondicionado», «juego de sala») si la consulta entera es un sinónimo
    continue when numnode(part) = 0;
    v_tsq := case when v_tsq is null then part else v_tsq && part end;
  end loop;
  for alt in select unnest(alts) from public.search_synonyms where term = public.im_norm(trim(p_q)) and term like '% %' loop
    v_tsq := coalesce(v_tsq || phraseto_tsquery('spanish', alt), phraseto_tsquery('spanish', alt));
  end loop;
  return v_tsq;
end;
$$;

create or replace function public.search_listings(p_q text)
returns setof public.listings
language plpgsql
stable
set search_path = public, extensions
as $$
declare
  v_n text := trim(regexp_replace(public.im_norm(left(p_q, 120)), '[^a-z0-9]+', ' ', 'g'));
  v_tsq tsquery := public.search_tsquery(left(p_q, 120));
begin
  if v_n = '' then
    return query select * from public.listings order by bumped_at desc nulls last limit 1000;
    return;
  end if;
  return query
    select l.*
      from public.listings l
     where (v_tsq is not null and l.search_doc @@ v_tsq)
        or (length(v_n) >= 4 and v_n <% l.search_text)
     order by (case when v_tsq is not null then ts_rank(l.search_doc, v_tsq) else 0 end)
              + word_similarity(v_n, l.search_text) desc,
              l.featured desc,
              l.bumped_at desc nulls last
     limit 1000;
end;
$$;

grant execute on function public.search_listings(text) to anon, authenticated;
grant execute on function public.search_tsquery(text) to anon, authenticated;

-- ───────────────────────── Búsquedas registradas ─────────────────────────
create table if not exists public.search_queries (
  q text not null,
  day date not null default current_date,
  n integer not null default 1,
  results integer not null default 0,
  primary key (q, day)
);
alter table public.search_queries enable row level security;
-- Sin políticas: solo se accede con las funciones de abajo

create or replace function public.log_search(p_q text, p_results integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_q text := trim(regexp_replace(public.im_norm(p_q), '\s+', ' ', 'g'));
begin
  if length(v_q) < 2 or length(v_q) > 60 then
    return;
  end if;
  insert into public.search_queries (q, day, n, results)
  values (v_q, current_date, 1, greatest(0, coalesce(p_results, 0)))
  on conflict (q, day) do update
    set n = public.search_queries.n + 1,
        results = excluded.results;
end;
$$;
grant execute on function public.log_search(text, integer) to anon, authenticated;

-- Sugerencias: búsquedas populares que empiezan igual, categorías, títulos de anuncios
-- públicos y, si no hay nada, «¿quisiste decir…?»
create or replace function public.search_suggest(p_q text)
returns json
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_n text := trim(regexp_replace(public.im_norm(left(coalesce(p_q, ''), 60)), '\s+', ' ', 'g'));
  v_tsq tsquery;
  v_out json;
begin
  if v_n = '' then
    select json_build_object('popular', coalesce(json_agg(q), '[]'::json))
      into v_out
      from (select q from public.search_queries
             where day > current_date - 30 and results > 0
             group by q order by sum(n) desc limit 8) t;
    return v_out;
  end if;

  v_tsq := public.search_tsquery(v_n);
  select json_build_object(
    'queries', coalesce((select json_agg(q) from (
        select q from public.search_queries
         where q like v_n || '%' and q <> v_n and day > current_date - 60 and results > 0
         group by q order by sum(n) desc limit 4) a), '[]'::json),
    'categories', coalesce((select json_agg(json_build_object('slug', slug, 'name', name)) from (
        select slug, name from public.categories
         where public.im_norm(name) like '%' || v_n || '%'
            or exists (select 1 from public.search_synonyms s where s.term = v_n and public.im_norm(name) = any (s.alts))
         order by id limit 3) c), '[]'::json),
    'listings', coalesce((select json_agg(json_build_object('id', id, 'title', title, 'image', images[1], 'price', price_usd, 'currency', currency)) from (
        select l.id, l.title, l.images, l.price_usd, l.currency
          from public.listings l
         where public.listing_is_public(l)
           and ((v_tsq is not null and l.search_doc @@ v_tsq) or (length(v_n) >= 4 and v_n <% l.search_text))
         order by (case when v_tsq is not null then ts_rank(l.search_doc, v_tsq) else 0 end) desc, l.bumped_at desc nulls last
         limit 5) li), '[]'::json),
    'didyoumean', (
        select w from (
          select q as w, similarity(q, v_n) as s from public.search_queries
           where results > 0 and day > current_date - 90 and q % v_n and q <> v_n
          union all
          select term, similarity(term, v_n) from public.search_synonyms where term % v_n and term <> v_n
          union all
          select public.im_norm(name), similarity(public.im_norm(name), v_n) from public.categories where public.im_norm(name) % v_n
        ) d order by s desc limit 1)
  ) into v_out;
  return v_out;
end;
$$;
grant execute on function public.search_suggest(text) to anon, authenticated;

-- Panel de admin: lo más buscado y lo que la gente busca y no encuentra
create or replace function public.admin_search_stats(p_days integer default 30)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo administradores';
  end if;
  return json_build_object(
    'top', coalesce((select json_agg(t) from (
        select q, sum(n)::int as n, (array_agg(results order by day desc))[1] as results
          from public.search_queries where day > current_date - p_days
         group by q order by sum(n) desc limit 15) t), '[]'::json),
    'empty', coalesce((select json_agg(t) from (
        select q, sum(n)::int as n
          from public.search_queries where day > current_date - p_days
         group by q having (array_agg(results order by day desc))[1] = 0
         order by sum(n) desc limit 15) t), '[]'::json),
    'total', (select coalesce(sum(n), 0)::int from public.search_queries where day > current_date - p_days)
  );
end;
$$;
grant execute on function public.admin_search_stats(integer) to authenticated;

-- Limpieza: las búsquedas se guardan 180 días
create or replace function public.purge_search_queries()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.search_queries where day < current_date - 180;
$$;
revoke all on function public.purge_search_queries() from public, anon, authenticated;

do $$
begin
  perform cron.unschedule('im-purge-searches');
exception when others then
  null;
end $$;
select cron.schedule('im-purge-searches', '41 4 * * *', 'select public.purge_search_queries()');
