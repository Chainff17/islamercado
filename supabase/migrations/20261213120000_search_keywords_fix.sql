-- Palabras clave de categoría solo genéricas (si no, «bicicleta» encontraba carros) y
-- corrección de faltas también sobre las palabras cubanas/sinónimos («nebera» → nevera).
update public.categories c set keywords = k.kw
from (values
  ('vehiculos', 'carro auto automovil coche maquina almendron vehiculo transporte'),
  ('inmuebles', 'inmueble propiedad vivienda casa'),
  ('telefonia', 'celular telefono movil smartphone'),
  ('electronica', 'electronica equipo'),
  ('computacion', 'computadora computacion informatica'),
  ('electrodomesticos', 'electrodomestico equipo'),
  ('energia', 'energia electricidad luz apagon corriente'),
  ('hogar', 'hogar casa muebles'),
  ('moda', 'ropa moda vestir'),
  ('deportes', 'deporte'),
  ('musica', 'musica'),
  ('mascotas', 'mascota animal'),
  ('ninos', 'nino ninos bebe infantil'),
  ('herramientas', 'herramienta'),
  ('agro', 'agro agricultura campo'),
  ('servicios', 'servicio'),
  ('empleos', 'empleo trabajo plaza vacante')
) as k(slug, kw)
where c.slug = k.slug;

update public.listings set title = title;

insert into public.search_synonyms (term, alts) values
  ('ifone', '{iphone}'),
  ('aifon', '{iphone}'),
  ('iphone', '{apple}'),
  ('lavadora', '{lavadora automatica}'),
  ('motorina', '{moto electrica,scooter}')
on conflict (term) do update set alts = excluded.alts;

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
  v_syn text;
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
    v_syn := w;
    -- Falta de ortografía en una palabra conocida («nebera» → nevera)
    if length(w) >= 4 and w !~ '^[0-9]+$'
       and not exists (select 1 from public.search_synonyms s where s.term in (w, regexp_replace(w, 's$', ''), regexp_replace(w, 'es$', '')))
       and not exists (select 1 from public.search_vocab v where v.word like (select lexeme from unnest(to_tsvector('spanish', w)) limit 1) || '%') then
      select s.term into v_syn from public.search_synonyms s
       where similarity(s.term, regexp_replace(w, 's$', '')) >= 0.4
       order by similarity(s.term, regexp_replace(w, 's$', '')) desc limit 1;
      if v_syn is null then
        v_syn := w;
      else
        part := part || phraseto_tsquery('spanish', v_syn);
      end if;
    end if;
    -- Sinónimos (también en plural: neveras → nevera)
    for alt in
      select unnest(s.alts) from public.search_synonyms s
       where s.term in (v_syn, regexp_replace(v_syn, 's$', ''), regexp_replace(v_syn, 'es$', ''))
      union
      select s.term from public.search_synonyms s
       where v_syn = any (s.alts) or regexp_replace(v_syn, 's$', '') = any (s.alts)
    loop
      part := part || phraseto_tsquery('spanish', alt);
    end loop;
    -- Falta de ortografía en una palabra de los anuncios: raíces parecidas del vocabulario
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
