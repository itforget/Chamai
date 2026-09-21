begin;

alter table public.bookings
  add column cancellation_reason text check (char_length(cancellation_reason) <= 500),
  add column cancelled_by uuid references auth.users(id);

-- Outbox transacional: nenhum endereço de e-mail fica acessível ao navegador.
create table public.booking_notifications (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  kind text not null check (kind in ('requested', 'confirmed', 'cancelled')),
  recipient_email text not null,
  payload jsonb not null,
  delivery_payload jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'sent', 'skipped', 'failed')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  lease_token uuid,
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (booking_id, kind, recipient_email)
);
alter table public.booking_notifications enable row level security;
revoke all on public.booking_notifications from public, anon, authenticated;
grant select, update on public.booking_notifications to service_role;
create index booking_notifications_pending_idx
  on public.booking_notifications(available_at) where status in ('pending', 'processing');

create function private.enqueue_booking_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
  v_professional_email text;
  v_payload jsonb;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then return new; end if;
    v_kind := 'requested';
  elsif new.status is distinct from old.status and new.status in ('confirmed', 'cancelled') then
    v_kind := new.status;
  else
    return new;
  end if;
  select u.email into v_professional_email
    from public.professionals p join auth.users u on u.id = p.user_id
    where p.id = new.professional_id;
  v_payload := jsonb_build_object(
    'serviceTitle', new.service_title, 'professionalName', new.professional_name,
    'customerName', new.customer_name, 'startsAt', new.starts_at,
    'reason', new.cancellation_reason
  );
  -- Novos pedidos vão ao profissional; confirmação vai ao cliente;
  -- cancelamentos/expiração/reagendamento avisam os dois participantes.
  if v_kind in ('requested', 'cancelled') and nullif(v_professional_email, '') is not null then
    insert into public.booking_notifications(booking_id, kind, recipient_email, payload)
      values (new.id, v_kind, v_professional_email, v_payload)
      on conflict do nothing;
  end if;
  if v_kind in ('confirmed', 'cancelled') and nullif(new.customer_email, '') is not null then
    insert into public.booking_notifications(booking_id, kind, recipient_email, payload)
      values (new.id, v_kind, new.customer_email, v_payload)
      on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.enqueue_booking_notification() from public, anon, authenticated;
create trigger booking_notification_outbox
  after insert or update of status on public.bookings
  for each row execute function private.enqueue_booking_notification();

-- Token de posse impede que um worker antigo finalize uma tentativa mais nova.
create function public.claim_booking_notifications(p_limit integer default 10)
returns setof public.booking_notifications
language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_notifications n set status = 'skipped'
    where n.status in ('pending', 'processing')
      and (n.lease_until is null or n.lease_until < now())
      and exists (select 1 from public.bookings b where b.id = n.booking_id
        and ((n.kind = 'requested' and
          (b.status <> 'pending' or b.created_at <= now() - interval '30 minutes' or b.starts_at <= now()))
          or (n.kind = 'confirmed' and b.status = 'cancelled')));
  -- Nunca repetir depois da janela de idempotência de 24h do provedor.
  update public.booking_notifications set status = 'failed'
    where status in ('pending', 'processing')
      and (lease_until is null or lease_until < now())
      and (attempts >= 8 or created_at < now() - interval '23 hours');
  return query
    with candidates as (
      select id from public.booking_notifications
      where status in ('pending', 'processing') and available_at <= now()
        and (lease_until is null or lease_until < now())
      order by available_at, created_at
      limit greatest(1, least(coalesce(p_limit, 10), 20))
      for update skip locked
    )
    update public.booking_notifications n
      set status = 'processing', attempts = attempts + 1,
          lease_token = gen_random_uuid(), lease_until = now() + interval '2 minutes'
      from candidates c where n.id = c.id returning n.*;
end;
$$;

create function public.finish_booking_notification(p_id uuid, p_token uuid, p_sent boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_notifications
    set status = case when p_sent then 'sent' when attempts >= 8 then 'failed' else 'pending' end,
        sent_at = case when p_sent then now() else null end,
        available_at = now() + make_interval(secs => least(1800, 30 * (2 ^ least(attempts, 6))::integer)),
        lease_until = null, lease_token = null
    where id = p_id and lease_token = p_token and status = 'processing';
end;
$$;
revoke all on function public.claim_booking_notifications(integer) from public, anon, authenticated;
revoke all on function public.finish_booking_notification(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.claim_booking_notifications(integer) to service_role;
grant execute on function public.finish_booking_notification(uuid, uuid, boolean) to service_role;

-- Mantém a assinatura antiga usada pelo reagendamento; cancelamento profissional
-- exige motivo e deve usar a nova RPC, que grava ator e motivo na mesma transação.
create function public.cancel_booking(p_booking_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_professional_user uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  select user_id into v_professional_user from public.professionals where id = v_booking.professional_id;
  if v_user <> v_booking.customer_id and v_user <> v_professional_user then
    raise exception 'INVALID_TRANSITION';
  end if;
  if v_booking.status not in ('pending', 'confirmed') or now() >= v_booking.starts_at then
    raise exception 'INVALID_TRANSITION';
  end if;
  if char_length(trim(coalesce(p_reason, ''))) > 500
    or (v_user = v_professional_user and char_length(trim(coalesce(p_reason, ''))) < 5) then
    raise exception 'CANCELLATION_REASON_REQUIRED';
  end if;
  update public.bookings set status = 'cancelled', updated_at = now(),
    cancellation_reason = nullif(trim(p_reason), ''), cancelled_by = v_user
    where id = p_booking_id;
  delete from public.busy_intervals where booking_id = p_booking_id;
end;
$$;
revoke all on function public.cancel_booking(uuid, text) from public, anon;
grant execute on function public.cancel_booking(uuid, text) to authenticated;

-- Uma tentativa persistida por profissional mantém os mesmos parâmetros/chaves
-- de idempotência mesmo entre abas, instâncias e falhas de rede.
create table public.billing_checkout_attempts (
  professional_id uuid primary key references public.professionals(id) on delete cascade,
  attempt_id uuid not null default gen_random_uuid(),
  customer_id text not null,
  price_id text not null,
  site_url text not null,
  session_id text,
  expires_at bigint not null default (extract(epoch from now())::bigint + 3600),
  created_at timestamptz not null default now()
);
alter table public.billing_checkout_attempts enable row level security;
revoke all on public.billing_checkout_attempts from public, anon, authenticated;
grant select, update on public.billing_checkout_attempts to service_role;

create function public.get_checkout_attempt(p_professional_id uuid, p_customer_id text, p_price_id text, p_site_url text)
returns setof public.billing_checkout_attempts
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.professionals where id = p_professional_id for update;
  if not found then raise exception 'PROFESSIONAL_NOT_FOUND'; end if;
  insert into public.billing_checkout_attempts(professional_id, customer_id, price_id, site_url)
    values (p_professional_id, p_customer_id, p_price_id, p_site_url)
    on conflict (professional_id) do nothing;
  return query select * from public.billing_checkout_attempts where professional_id = p_professional_id;
end;
$$;

-- Só o servidor pode liberar uma tentativa após consultar a expiração na Stripe.
create function public.release_checkout_attempt(p_professional_id uuid, p_attempt_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.billing_checkout_attempts
    where professional_id = p_professional_id and attempt_id = p_attempt_id;
$$;
revoke all on function public.get_checkout_attempt(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.release_checkout_attempt(uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_checkout_attempt(uuid, text, text, text) to service_role;
grant execute on function public.release_checkout_attempt(uuid, uuid) to service_role;

-- Compatibilidade para os clientes anteriores e reagendamento.
create or replace function public.change_booking_status(p_booking_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $body$
declare
  v_user uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_owner uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_status = 'cancelled' then
    perform public.cancel_booking(p_booking_id, '');
    return;
  end if;
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  select user_id into v_owner from public.professionals where id = v_booking.professional_id;
  if v_user <> v_owner then raise exception 'INVALID_TRANSITION'; end if;
  if p_status = 'confirmed' then
    if v_booking.status <> 'pending' or v_booking.starts_at <= now()
      or v_booking.created_at <= now() - interval '30 minutes' then
      raise exception 'INVALID_TRANSITION';
    end if;
  elsif p_status = 'in_progress' then
    if v_booking.status <> 'confirmed' or now() < v_booking.starts_at - interval '15 minutes' then
      raise exception 'INVALID_TRANSITION';
    end if;
  elsif p_status = 'completed' then
    if v_booking.status <> 'in_progress' then raise exception 'INVALID_TRANSITION'; end if;
  else
    raise exception 'INVALID_TRANSITION';
  end if;
  update public.bookings set status = p_status, updated_at = now() where id = p_booking_id;
end;
$body$;
revoke all on function public.change_booking_status(uuid, text) from public, anon;
grant execute on function public.change_booking_status(uuid, text) to authenticated;

commit;
