-- Separa contas de cliente e profissional e permite vários serviços por perfil.
begin;

create table public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  account_type text not null check (account_type in ('customer', 'professional')),
  created_at timestamptz not null default now()
);

insert into public.user_profiles (id, account_type)
select
  u.id,
  case when p.user_id is null then 'customer' else 'professional' end
from auth.users u
left join public.professionals p on p.user_id = u.id
on conflict (id) do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id, account_type)
  values (
    new.id,
    case
      when coalesce(new.raw_user_meta_data ->> 'account_type', '') = 'professional'
        then 'professional'
      else 'customer'
    end
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table public.professional_services (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals(id) on delete cascade,
  service_type text not null references public.service_types(id) on update cascade,
  title text not null check (char_length(title) between 5 and 100),
  description text not null check (char_length(description) between 20 and 1200),
  price_cents integer not null check (price_cents between 1000 and 500000),
  duration_minutes smallint not null check (duration_minutes between 30 and 480 and duration_minutes % 30 = 0),
  buffer_minutes smallint not null default 60 check (buffer_minutes between 0 and 180 and buffer_minutes % 30 = 0),
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (professional_id, service_type)
);

insert into public.professional_services (
  professional_id, service_type, title, description, price_cents, duration_minutes, buffer_minutes
)
select
  id, service_type, service_title, bio, price_cents, duration_minutes, buffer_minutes
from public.professionals;

alter table public.bookings
  add column professional_service_id uuid references public.professional_services(id) on delete set null;

update public.bookings b
set professional_service_id = service.id
from public.professional_services service
where service.professional_id = b.professional_id;

drop function if exists public.create_booking(uuid, timestamptz, text, text, text, uuid);
create function public.create_booking(
  p_service_id uuid,
  p_starts_at timestamptz,
  p_neighborhood text,
  p_address text,
  p_notes text,
  p_request_id uuid
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_service public.professional_services%rowtype;
  v_professional public.professionals%rowtype;
  v_booking_id uuid;
  v_ends_at timestamptz;
  v_busy_ends_at timestamptz;
  v_local timestamp;
  v_weekday integer;
  v_start_minute integer;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if not exists (
    select 1 from public.user_profiles
    where id = v_user_id and account_type = 'customer'
  ) then raise exception 'CUSTOMER_ACCOUNT_REQUIRED' using errcode = 'P0001'; end if;

  select service.* into v_service
  from public.professional_services service
  join public.professionals professional on professional.id = service.professional_id
  where service.id = p_service_id
    and service.status = 'active'
    and professional.active
  for update of service, professional;
  if not found then raise exception 'SERVICE_NOT_AVAILABLE' using errcode = 'P0001'; end if;
  select * into v_professional
  from public.professionals
  where id = v_service.professional_id;

  select id into v_booking_id
  from public.bookings
  where customer_id = v_user_id and request_id = p_request_id;
  if found then return v_booking_id; end if;

  if v_professional.user_id = v_user_id then raise exception 'OWN_BOOKING' using errcode = 'P0001'; end if;
  if not exists (
    select 1 from public.professional_regions
    where professional_id = v_professional.id and region_name = p_neighborhood
  ) then raise exception 'AREA_NOT_SERVED' using errcode = 'P0001'; end if;
  if char_length(trim(p_address)) not between 8 and 300 or char_length(coalesce(p_notes, '')) > 1000 then
    raise exception 'INVALID_BOOKING_DATA' using errcode = 'P0001';
  end if;
  if p_starts_at < now() + interval '2 hours' or p_starts_at > now() + interval '60 days' then
    raise exception 'OUTSIDE_SCHEDULE' using errcode = 'P0001';
  end if;

  v_local := p_starts_at at time zone 'America/Sao_Paulo';
  v_weekday := extract(dow from v_local)::integer;
  v_start_minute := extract(hour from v_local)::integer * 60 + extract(minute from v_local)::integer;
  if extract(second from v_local) <> 0 or (v_start_minute % 30) <> 0 then
    raise exception 'OUTSIDE_SCHEDULE' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.weekly_schedules schedule
    where schedule.professional_id = v_professional.id
      and schedule.weekday = v_weekday
      and v_start_minute >= schedule.start_minute
      and v_start_minute + v_service.duration_minutes <= schedule.end_minute
  ) then raise exception 'OUTSIDE_SCHEDULE' using errcode = 'P0001'; end if;

  v_ends_at := p_starts_at + make_interval(mins => v_service.duration_minutes);
  v_busy_ends_at := v_ends_at + make_interval(mins => v_service.buffer_minutes);
  v_booking_id := gen_random_uuid();

  insert into public.bookings (
    id, request_id, professional_id, professional_service_id, customer_id, professional_name, service_title,
    starts_at, ends_at, price_cents, neighborhood, address, notes
  ) values (
    v_booking_id, p_request_id, v_professional.id, v_service.id, v_user_id, v_professional.display_name, v_service.title,
    p_starts_at, v_ends_at, v_service.price_cents, p_neighborhood, trim(p_address), coalesce(trim(p_notes), '')
  );

  begin
    insert into public.busy_intervals (professional_id, booking_id, kind, starts_at, ends_at)
    values (v_professional.id, v_booking_id, 'booking', p_starts_at, v_busy_ends_at);
  exception when exclusion_violation then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;

  return v_booking_id;
end;
$$;

drop function if exists public.register_professional(text, text, text, text, integer, integer, text[]);
create function public.save_professional_profile(
  p_name text,
  p_neighborhoods text[]
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_professional_id uuid;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if not exists (
    select 1 from public.user_profiles
    where id = v_user_id and account_type = 'professional'
  ) then raise exception 'PROFESSIONAL_ACCOUNT_REQUIRED' using errcode = 'P0001'; end if;
  if char_length(trim(p_name)) not between 3 and 80
    or coalesce(cardinality(p_neighborhoods), 0) < 1
    or cardinality(p_neighborhoods) <> (select count(distinct region_name) from unnest(p_neighborhoods) region_name)
    or exists (
      select 1
      from unnest(p_neighborhoods) region_name
      left join public.administrative_regions region on region.name = region_name and region.active
      where region.name is null
    )
  then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;

  insert into public.professionals (user_id, display_name)
  values (v_user_id, trim(p_name))
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    active = true,
    updated_at = now()
  returning id into v_professional_id;

  delete from public.professional_regions where professional_id = v_professional_id;
  insert into public.professional_regions (professional_id, region_name)
  select v_professional_id, region_name from unnest(p_neighborhoods) region_name;

  if not exists (select 1 from public.weekly_schedules where professional_id = v_professional_id) then
    insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
    select v_professional_id, day, 480, 1080 from generate_series(1, 6) day;
  end if;
  return v_professional_id;
end;
$$;

create function public.save_professional_service(
  p_service_id uuid,
  p_service_type text,
  p_title text,
  p_description text,
  p_price integer,
  p_duration integer
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_professional_id uuid;
  v_result_id uuid;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  select id into v_professional_id from public.professionals where user_id = v_user_id;
  if not found or not exists (
    select 1 from public.user_profiles where id = v_user_id and account_type = 'professional'
  ) then raise exception 'PROFESSIONAL_ACCOUNT_REQUIRED' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.service_types where id = p_service_type and active)
    or char_length(trim(p_title)) not between 5 and 100
    or char_length(trim(p_description)) not between 20 and 1200
    or p_price not between 1000 and 500000
    or p_duration not between 30 and 480 or p_duration % 30 <> 0
  then raise exception 'INVALID_SERVICE_DATA' using errcode = 'P0001'; end if;

  if p_service_id is null then
    insert into public.professional_services (
      professional_id, service_type, title, description, price_cents, duration_minutes
    ) values (
      v_professional_id, p_service_type, trim(p_title), trim(p_description), p_price, p_duration
    ) returning id into v_result_id;
  else
    update public.professional_services
    set service_type = p_service_type,
      title = trim(p_title),
      description = trim(p_description),
      price_cents = p_price,
      duration_minutes = p_duration,
      updated_at = now()
    where id = p_service_id and professional_id = v_professional_id
    returning id into v_result_id;
    if not found then raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001'; end if;
  end if;
  return v_result_id;
end;
$$;

create function public.set_professional_service_status(
  p_service_id uuid,
  p_status text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if p_status not in ('active', 'paused') then raise exception 'INVALID_SERVICE_STATUS' using errcode = 'P0001'; end if;
  update public.professional_services service
  set status = p_status, updated_at = now()
  from public.professionals professional
  where service.id = p_service_id
    and professional.id = service.professional_id
    and professional.user_id = v_user_id;
  if not found then raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001'; end if;
end;
$$;

create function public.delete_professional_service(p_service_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  delete from public.professional_services service
  using public.professionals professional
  where service.id = p_service_id
    and professional.id = service.professional_id
    and professional.user_id = v_user_id;
  if not found then raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001'; end if;
end;
$$;

alter table public.user_profiles enable row level security;
alter table public.professional_services enable row level security;

create policy user_profiles_own_read on public.user_profiles for select
  to authenticated using ((select auth.uid()) = id);
create policy professional_services_public_or_owner_read on public.professional_services for select
  to anon, authenticated using (
    (status = 'active' and exists (
      select 1 from public.professionals professional
      where professional.id = professional_services.professional_id and professional.active
    ))
    or exists (
      select 1 from public.professionals professional
      where professional.id = professional_services.professional_id and professional.user_id = (select auth.uid())
    )
  );

revoke all on public.user_profiles, public.professional_services from anon, authenticated;
grant select on public.user_profiles, public.professional_services to authenticated;
grant select on public.professional_services to anon;

revoke all on function public.create_booking(uuid, timestamptz, text, text, text, uuid) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, text, text, text, uuid) to authenticated;
revoke all on function public.save_professional_profile(text, text[]) from public, anon;
grant execute on function public.save_professional_profile(text, text[]) to authenticated;
revoke all on function public.save_professional_service(uuid, text, text, text, integer, integer) from public, anon;
grant execute on function public.save_professional_service(uuid, text, text, text, integer, integer) to authenticated;
revoke all on function public.set_professional_service_status(uuid, text) from public, anon;
grant execute on function public.set_professional_service_status(uuid, text) to authenticated;
revoke all on function public.delete_professional_service(uuid) from public, anon;
grant execute on function public.delete_professional_service(uuid) to authenticated;

alter table public.professionals drop constraint professionals_service_type_fkey;
alter table public.professionals drop column service_type;
alter table public.professionals drop column service_title;
alter table public.professionals drop column bio;
alter table public.professionals drop column price_cents;
alter table public.professionals drop column duration_minutes;
alter table public.professionals drop column buffer_minutes;

commit;
