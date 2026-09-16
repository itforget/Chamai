begin;

-- Os webhooks da Stripe podem ser reenviados e entregues fora de ordem. Mantemos
-- o ID do evento para que o processamento seja idempotente e a data para não
-- deixar um estado antigo substituir o estado mais recente da assinatura.
create table public.stripe_webhook_events (
  stripe_event_id text primary key,
  event_type text not null,
  event_created_at timestamptz not null,
  received_at timestamptz not null default now()
);

create index stripe_webhook_events_created_at_idx
  on public.stripe_webhook_events (event_created_at);

alter table public.stripe_webhook_events enable row level security;
revoke all on table public.stripe_webhook_events from anon, authenticated;

alter table public.professional_subscriptions
  add column stripe_event_created_at timestamptz;

create or replace function private.record_stripe_webhook_event(
  p_event_id text,
  p_event_type text,
  p_event_created_at timestamptz
)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  if p_event_id is null or length(trim(p_event_id)) = 0 then
    raise exception 'STRIPE_EVENT_ID_REQUIRED' using errcode = '22023';
  end if;

  insert into public.stripe_webhook_events (
    stripe_event_id,
    event_type,
    event_created_at
  ) values (
    p_event_id,
    p_event_type,
    p_event_created_at
  ) on conflict (stripe_event_id) do nothing;

  return found;
end;
$$;

create or replace function public.record_stripe_checkout_event(
  p_event_id text,
  p_event_type text,
  p_event_created_at timestamptz,
  p_professional_id uuid,
  p_customer_id text,
  p_subscription_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_event_type not in (
    'checkout.session.completed',
    'checkout.session.async_payment_succeeded'
  ) then
    raise exception 'STRIPE_EVENT_TYPE_INVALID' using errcode = '22023';
  end if;

  if p_professional_id is null
    or p_customer_id is null or length(trim(p_customer_id)) = 0
    or p_subscription_id is null or length(trim(p_subscription_id)) = 0 then
    raise exception 'STRIPE_CHECKOUT_REFERENCE_REQUIRED' using errcode = '22023';
  end if;

  if not private.record_stripe_webhook_event(
    p_event_id,
    p_event_type,
    p_event_created_at
  ) then
    return false;
  end if;

  -- A assinatura é associada aqui apenas quando ainda não há referência. Em
  -- uma nova contratação, o evento de assinatura (que consulta o customer)
  -- é a fonte de verdade e pode trocar a referência com segurança.
  update public.professional_subscriptions
  set stripe_customer_id = coalesce(stripe_customer_id, p_customer_id),
      stripe_subscription_id = coalesce(stripe_subscription_id, p_subscription_id),
      updated_at = now()
  where professional_id = p_professional_id;

  if not found then
    raise exception 'BILLING_PROFESSIONAL_NOT_FOUND' using errcode = 'P0001';
  end if;

  return true;
end;
$$;

create or replace function public.sync_stripe_subscription_event(
  p_event_id text,
  p_event_type text,
  p_event_created_at timestamptz,
  p_subscription_id text,
  p_customer_id text,
  p_stripe_status text,
  p_current_period_ends_at timestamptz,
  p_metadata_professional_id uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_professional_id uuid;
begin
  if p_subscription_id is null or length(trim(p_subscription_id)) = 0
    or p_customer_id is null or length(trim(p_customer_id)) = 0
    or p_stripe_status is null or length(trim(p_stripe_status)) = 0 then
    raise exception 'STRIPE_SUBSCRIPTION_REFERENCE_REQUIRED' using errcode = '22023';
  end if;

  if not private.record_stripe_webhook_event(
    p_event_id,
    p_event_type,
    p_event_created_at
  ) then
    return false;
  end if;

  -- IDs já persistidos são a fonte principal. Metadata é apenas a alternativa
  -- para o primeiro evento, quando ainda não existe uma associação local.
  select subscription.professional_id
    into v_professional_id
  from public.professional_subscriptions subscription
  where subscription.stripe_subscription_id = p_subscription_id;

  if v_professional_id is null then
    select subscription.professional_id
      into v_professional_id
    from public.professional_subscriptions subscription
    where subscription.stripe_customer_id = p_customer_id;
  end if;

  if v_professional_id is null then
    v_professional_id := p_metadata_professional_id;
  end if;

  if v_professional_id is null then
    raise exception 'BILLING_PROFESSIONAL_NOT_FOUND' using errcode = 'P0001';
  end if;

  update public.professional_subscriptions
  set status = case
        when p_stripe_status in ('active', 'trialing') then 'active'
        else 'cancelled'
      end,
      current_period_ends_at = case
        when p_stripe_status in ('active', 'trialing')
          then p_current_period_ends_at
        else null
      end,
      stripe_customer_id = p_customer_id,
      stripe_subscription_id = p_subscription_id,
      stripe_status = p_stripe_status,
      stripe_event_created_at = p_event_created_at,
      updated_at = now()
  where professional_id = v_professional_id
    and (
      stripe_event_created_at is null
      or stripe_event_created_at < p_event_created_at
    );

  return true;
end;
$$;

revoke all on function public.record_stripe_checkout_event(
  text, text, timestamptz, uuid, text, text
) from public, anon, authenticated;
revoke all on function public.sync_stripe_subscription_event(
  text, text, timestamptz, text, text, text, timestamptz, uuid
) from public, anon, authenticated;
grant execute on function public.record_stripe_checkout_event(
  text, text, timestamptz, uuid, text, text
) to service_role;
grant execute on function public.sync_stripe_subscription_event(
  text, text, timestamptz, text, text, text, timestamptz, uuid
) to service_role;

commit;
