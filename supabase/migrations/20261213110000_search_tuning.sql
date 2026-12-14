-- Ajustes de la búsqueda:
--  · categories.keywords: palabras que la gente usa para cada categoría (un Lada aparece al buscar «carro» o «máquina»)
--  · plurales en los sinónimos («neveras» → nevera)
--  · corrección por palabra con el vocabulario real de los anuncios («nebera samsung»)

alter table public.categories add column if not exists keywords text not null default '';

update public.categories c set keywords = k.kw
from (values
  ('vehiculos', 'carro auto automovil coche maquina almendron moto motor motorina bicicleta vehiculo transporte camion'),
  ('inmuebles', 'casa apartamento vivienda habitacion cuarto terreno local inmueble renta alquiler permuta'),
  ('telefonia', 'celular telefono movil smartphone cel'),
  ('electronica', 'electronica televisor tv tele bocina audifonos consola camara'),
  ('computacion', 'computadora laptop pc portatil tablet impresora computacion'),
  ('electrodomesticos', 'electrodomestico refrigerador nevera frio lavadora cocina olla arrocera split aire ventilador'),
  ('energia', 'energia planta electrica generador panel solar bateria inversor ecoflow luz apagon'),
  ('hogar', 'hogar muebles casa decoracion cocina colchon'),
  ('moda', 'ropa zapatos tenis pulover vestido moda calzado'),
  ('deportes', 'deporte gimnasio bicicleta pesas pelota'),
  ('musica', 'musica instrumento guitarra piano bocina'),
  ('mascotas', 'mascota perro gato cachorro animal'),
  ('ninos', 'nino bebe juguete coche cuna ninos'),
  ('herramientas', 'herramienta taladro construccion materiales'),
  ('agro', 'agro campo semillas animales finca viandas'),
  ('servicios', 'servicio reparacion clases mensajeria'),
  ('empleos', 'empleo trabajo plaza oferta vacante')
) as k(slug, kw)
where c.slug = k.slug;

-- Texto de búsqueda con las palabras clave de la categoría
create or replace function public.set_listing_search()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_cat text;
  v_kw text;
  v_attrs text;
begin
  select name, keywords into v_cat, v_kw from public.categories where id = new.category_id;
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
    setweight(to_tsvector('spanish', public.im_norm(concat_ws(' ', new.city, new.province, v_kw))), 'C') ||
    setweight(to_tsvector('spanish', public.im_norm(left(new.description, 2000))), 'D');
  return new;
end;
$$;

update public.listings set title = title;

-- Vocabulario de los anuncios activos (raíces en español), para corregir faltas palabra a palabra
create table if not exists public.search_vocab (
  word text primary key,
  ndoc integer not null default 0
);
alter table public.search_vocab enable row level security;
create index if not exists idx_search_vocab_trgm on public.search_vocab using gin (word extensions.gin_trgm_ops);

create or replace function public.refresh_search_vocab()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.search_vocab;
  insert into public.search_vocab (word, ndoc)
  select word, ndoc
    from ts_stat($q$select search_doc from public.listings where status = 'active' and moderation_status = 'approved' and blocked_at is null$q$)
   where length(word) between 3 and 30;
end;
$$;
revoke all on function public.refresh_search_vocab() from public, anon, authenticated;
select public.refresh_search_vocab();

do $$
begin
  perform cron.unschedule('im-search-vocab');
exception when others then
  null;
end $$;
select cron.schedule('im-search-vocab', '*/30 * * * *', 'select public.refresh_search_vocab()');

create or replace function public.search_tsquery(p_q text)
returns tsquery
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_words text[];
  v_tsq tsquery;
  w text;
  v_stem text;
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
    continue when numnode(part) = 0;  -- palabra vacía («de», «la», «con»…)
    -- Sinónimos (también en plural: neveras → nevera, celulares → celular)
    for alt in
      select unnest(s.alts) from public.search_synonyms s
       where s.term in (w, regexp_replace(w, 's$', ''), regexp_replace(w, 'es$', ''))
      union
      select s.term from public.search_synonyms s
       where w = any (s.alts) or regexp_replace(w, 's$', '') = any (s.alts)
    loop
      part := part || phraseto_tsquery('spanish', alt);
    end loop;
    -- Faltas de ortografía: si la raíz no existe en los anuncios, probar las más parecidas
    if length(w) >= 4 and w !~ '^[0-9]+$' then
      v_stem := (select lexeme from unnest(to_tsvector('spanish', w)) limit 1);
      if v_stem is not null and not exists (select 1 from public.search_vocab where word like v_stem || '%') then
        for alt in
          select word from public.search_vocab
           where similarity(word, v_stem) >= 0.45
           order by similarity(word, v_stem) desc, ndoc desc
           limit 2
        loop
          part := part || quote_literal(alt)::tsquery;
        end loop;
      end if;
    end if;
    v_tsq := case when v_tsq is null then part else v_tsq && part end;
  end loop;
  -- Frases enteras con sinónimo («juego de sala»)
  for alt in select unnest(alts) from public.search_synonyms where term = public.im_norm(trim(p_q)) and term like '% %' loop
    v_tsq := coalesce(v_tsq || phraseto_tsquery('spanish', alt), phraseto_tsquery('spanish', alt));
  end loop;
  return v_tsq;
end;
$$;
grant execute on function public.search_tsquery(text) to anon, authenticated;
