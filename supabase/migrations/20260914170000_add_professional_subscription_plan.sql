-- O primeiro mês é gratuito; depois, o plano profissional custa R$ 80 por mês.
begin;

create schema if not exists private;

create table public.professional_subscriptions (
  professional_id uuid primary key references public.professionals(id) on delete cascade,
  status text not null default 'trial'
    check (status in ('trial', 'active', 'cancelled')),
  monthly_price_cents integer not null default 8000
    check (monthly_price_cents = 8000),
  trial_started_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '30 days'),
  current_period_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (trial_ends_at > trial_started_at),
  check (
    (status = 'active' and current_period_ends_at is not null)
    or (status in ('trial', 'cancelled'))
  )
);

create index professional_subscriptions_current_idx
  on public.professional_subscriptions (professional_id, status, trial_ends_at, current_period_ends_at);

alter table public.professional_subscriptions enable row level security;

create policy professional_subscriptions_owner_read
  on public.professional_subscriptions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.professionals
      where professionals.id = professional_subscriptions.professional_id
        and professionals.user_id = (select auth.uid())
    )
  );

create or replace function private.professional_plan_is_current(p_professional_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.professional_subscriptions subscription
    where subscription.professional_id = p_professional_id
      and (
        (subscription.status = 'trial' and subscription.trial_ends_at > now())
        or (
          subscription.status = 'active'
          and subscription.current_period_ends_at > now()
        )
      )
  );
$$;

revoke all on function private.professional_plan_is_current(uuid) from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.professional_plan_is_current(uuid) to anon, authenticated;

create function private.start_professional_trial()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.professional_subscriptions (
    professional_id,
    status,
    monthly_price_cents,
    trial_started_at,
    trial_ends_at
  ) values (
    new.id,
    'trial',
    8000,
    now(),
    now() + interval '30 days'
  ) on conflict (professional_id) do nothing;
  return new;
end;
$$;

create trigger professionals_start_trial
  after insert on public.professionals
  for each row execute function private.start_professional_trial();

-- Perfis já existentes também recebem seus 30 dias gratuitos a partir desta aplicação.
insert into public.professional_subscriptions (
  professional_id,
  status,
  monthly_price_cents,
  trial_started_at,
  trial_ends_at
)
select id, 'trial', 8000, now(), now() + interval '30 days'
from public.professionals
on conflict (professional_id) do nothing;

drop policy if exists professional_services_public_or_owner_read on public.professional_services;
create policy professional_services_public_or_owner_read
  on public.professional_services
  for select
  using (
    (
      status = 'active'
      and exists (
        select 1
        from public.professionals
        where professionals.id = professional_services.professional_id
          and professionals.active
      )
      and private.professional_plan_is_current(professional_id)
    )
    or exists (
      select 1
      from public.professionals
      where professionals.id = professional_services.professional_id
        and professionals.user_id = (select auth.uid())
    )
  );

create function private.prevent_expired_plan_booking()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.professional_plan_is_current(new.professional_id) then
    raise exception 'PROFESSIONAL_PLAN_INACTIVE' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger bookings_require_current_professional_plan
  before insert or update of professional_id on public.bookings
  for each row execute function private.prevent_expired_plan_booking();

commit;
