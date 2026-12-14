-- ============================================================================
-- Chat: fotos, ofertas con contraoferta y mensajes de sistema
--  · messages.kind: text | image | offer | system
--  · Fotos en un bucket privado «chat-images»: solo las ven los dos de la conversación
--  · Ofertas: pending → accepted / rejected / countered / withdrawn (solo con respond_offer)
-- ============================================================================

alter table public.messages
  add column if not exists kind text not null default 'text',
  add column if not exists image text,
  add column if not exists offer_amount numeric(14, 2),
  add column if not exists offer_currency text,
  add column if not exists offer_status text,
  add column if not exists offer_parent uuid references public.messages(id) on delete set null;

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (
  kind in ('text', 'image', 'offer', 'system')
  and (kind <> 'image' or image is not null)
  and (kind <> 'offer' or (offer_amount > 0 and offer_amount < 100000000 and offer_currency in ('USD', 'CUP', 'MLC')))
  and (offer_status is null or offer_status in ('pending', 'accepted', 'rejected', 'countered', 'withdrawn'))
);

create index if not exists idx_messages_offer_parent on public.messages (offer_parent) where offer_parent is not null;
create index if not exists idx_messages_pending_offers on public.messages (listing_id, sender_id) where offer_status = 'pending';

-- Protección: lo que el cliente puede y no puede escribir
create or replace function public.guard_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
DECLARE v_count int; v_new boolean; v_internal boolean := coalesce(current_setting('im.msg_internal', true), '') = '1';
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF public.is_banned(NEW.sender_id) THEN
      RAISE EXCEPTION 'Tu cuenta está suspendida. No puedes enviar mensajes.' USING ERRCODE = 'P0001';
    END IF;
    v_new := public.account_is_new(NEW.sender_id);
    SELECT count(*) INTO v_count FROM public.messages WHERE sender_id = NEW.sender_id AND created_at > now() - interval '1 minute';
    IF v_count >= (CASE WHEN v_new THEN 5 ELSE 15 END) THEN
      RAISE EXCEPTION 'Estás enviando mensajes muy rápido. Espera un minuto.' USING ERRCODE = 'P0001';
    END IF;
    SELECT count(*) INTO v_count FROM public.messages WHERE sender_id = NEW.sender_id AND created_at > now() - interval '24 hours';
    IF v_count >= (CASE WHEN v_new THEN 60 ELSE 300 END) THEN
      RAISE EXCEPTION 'Llegaste al límite diario de mensajes. Inténtalo mañana.' USING ERRCODE = 'P0001';
    END IF;
    -- Cuentas nuevas: como mucho 15 conversaciones distintas al día (anti-spam masivo)
    IF v_new THEN
      SELECT count(DISTINCT listing_id) INTO v_count FROM public.messages
        WHERE sender_id = NEW.sender_id AND created_at > now() - interval '24 hours' AND listing_id <> NEW.listing_id;
      IF v_count >= 15 THEN
        RAISE EXCEPTION 'Las cuentas nuevas pueden escribir a 15 anuncios distintos al día.' USING ERRCODE = 'P0001';
      END IF;
    END IF;

    IF NEW.kind = 'system' AND NOT v_internal THEN
      RAISE EXCEPTION 'Tipo de mensaje no permitido.' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.kind = 'image' THEN
      -- La foto tiene que estar en la carpeta del que la envía
      IF NEW.image IS NULL OR NEW.image NOT LIKE NEW.sender_id::text || '/%' OR NEW.image LIKE '%..%' THEN
        RAISE EXCEPTION 'Foto no válida.' USING ERRCODE = 'P0001';
      END IF;
      NEW.body := CASE WHEN btrim(coalesce(NEW.body, '')) IN ('', '📷') THEN '📷 Foto' ELSE NEW.body END;
    ELSE
      NEW.image := NULL;
    END IF;
    IF NEW.kind = 'offer' THEN
      NEW.offer_status := 'pending';
      NEW.body := 'Oferta: ' || regexp_replace(NEW.offer_amount::text, '\.?0+$', '') || ' ' || NEW.offer_currency;
      IF NOT v_internal THEN
        NEW.offer_parent := NULL;
      END IF;
      -- Una oferta nueva reemplaza a la anterior del mismo usuario en esta conversación
      PERFORM set_config('im.msg_internal', '1', true);
      UPDATE public.messages SET offer_status = 'withdrawn'
       WHERE listing_id = NEW.listing_id AND sender_id = NEW.sender_id AND receiver_id = NEW.receiver_id
         AND offer_status = 'pending';
      IF NOT v_internal THEN
        PERFORM set_config('im.msg_internal', '', true);
      END IF;
    ELSE
      NEW.offer_amount := NULL;
      NEW.offer_currency := NULL;
      NEW.offer_status := NULL;
      NEW.offer_parent := NULL;
    END IF;
    NEW.read_at := NULL;
    NEW.created_at := now();
  ELSE
    NEW.id := OLD.id;
    NEW.body := OLD.body;
    NEW.sender_id := OLD.sender_id;
    NEW.receiver_id := OLD.receiver_id;
    NEW.listing_id := OLD.listing_id;
    NEW.created_at := OLD.created_at;
    NEW.kind := OLD.kind;
    NEW.image := OLD.image;
    NEW.offer_amount := OLD.offer_amount;
    NEW.offer_currency := OLD.offer_currency;
    NEW.offer_parent := OLD.offer_parent;
    IF NOT v_internal THEN
      NEW.offer_status := OLD.offer_status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Responder a una oferta: aceptar, rechazar o contraofertar (solo quien la recibió)
create or replace function public.respond_offer(p_message uuid, p_action text, p_amount numeric default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.messages;
  v_id uuid;
  v_txt text;
begin
  select * into m from public.messages where id = p_message for update;
  if m.id is null or m.kind <> 'offer' or m.receiver_id is distinct from auth.uid() then
    raise exception 'Oferta no encontrada.' using errcode = 'P0001';
  end if;
  if m.offer_status <> 'pending' then
    raise exception 'Esta oferta ya fue respondida.' using errcode = 'P0001';
  end if;
  if p_action not in ('accept', 'reject', 'counter') then
    raise exception 'Acción no válida.' using errcode = 'P0001';
  end if;

  perform set_config('im.msg_internal', '1', true);
  v_txt := regexp_replace(m.offer_amount::text, '\.?0+$', '') || ' ' || m.offer_currency;

  if p_action = 'counter' then
    if p_amount is null or p_amount <= 0 then
      raise exception 'Indica el precio de tu contraoferta.' using errcode = 'P0001';
    end if;
    update public.messages set offer_status = 'countered' where id = m.id;
    insert into public.messages (listing_id, sender_id, receiver_id, body, kind, offer_amount, offer_currency, offer_parent)
    values (m.listing_id, auth.uid(), m.sender_id, 'Contraoferta', 'offer', round(p_amount, 2), m.offer_currency, m.id)
    returning id into v_id;
  else
    update public.messages set offer_status = case when p_action = 'accept' then 'accepted' else 'rejected' end where id = m.id;
    insert into public.messages (listing_id, sender_id, receiver_id, body, kind, offer_parent)
    values (m.listing_id, auth.uid(), m.sender_id,
            case when p_action = 'accept'
                 then '✅ Oferta aceptada: ' || v_txt || '. Pónganse de acuerdo para la entrega y el pago.'
                 else '❌ Oferta de ' || v_txt || ' rechazada.' end,
            'system', null)
    returning id into v_id;
  end if;
  perform set_config('im.msg_internal', '', true);
  return v_id;
end;
$$;
revoke all on function public.respond_offer(uuid, text, numeric) from public, anon;
grant execute on function public.respond_offer(uuid, text, numeric) to authenticated;

-- ───────────────────────── Fotos del chat (bucket privado) ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists chat_images_insert_own on storage.objects;
create policy chat_images_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-images' and (storage.foldername(name))[1] = (auth.uid())::text);

drop policy if exists chat_images_select_participants on storage.objects;
create policy chat_images_select_participants on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-images'
    and (
      (storage.foldername(name))[1] = (auth.uid())::text
      or exists (select 1 from public.messages m where m.image = name and (m.receiver_id = auth.uid() or m.sender_id = auth.uid()))
      or public.is_admin()
    )
  );

drop policy if exists chat_images_delete_own on storage.objects;
create policy chat_images_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'chat-images' and (storage.foldername(name))[1] = (auth.uid())::text);

create index if not exists idx_messages_image on public.messages (image) where image is not null;
