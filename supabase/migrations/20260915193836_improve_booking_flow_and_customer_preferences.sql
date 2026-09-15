begin;

alter table public.bookings
  add column rescheduled_from_id uuid references public.bookings(id) on delete set null;

create index bookings_rescheduled_from_id_idx
  on public.bookings (rescheduled_from_id)
  where rescheduled_from_id is not null;

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (char_length(label) between 2 and 40),
  address text not null check (char_length(address) between 8 and 300),
  neighborhood text not null references public.administrative_regions(name),
  latitude numeric(8, 6),
  longitude numeric(9, 6),
  notes text not null default '' check (char_length(notes) <= 1000),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, label),
  constraint customer_addresses_coordinates_check check (
    (latitude is null and longitude is null)
    or (latitude between -90 and 90 and longitude between -180 and 180)
  )
);

create index customer_addresses_customer_default_idx
  on public.customer_addresses (customer_id, is_default desc, updated_at desc);

create table public.customer_favorites (
  customer_id uuid not null references auth.users(id) on delete cascade,
  professional_service_id uuid not null references public.professional_services(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, professional_service_id)
);

create index customer_favorites_service_idx
  on public.customer_favorites (professional_service_id);

alter table public.customer_addresses enable row level security;
alter table public.customer_favorites enable row level security;

create policy customer_addresses_own_read on public.customer_addresses
  for select to authenticated
  using ((select auth.uid()) = customer_id);

create policy customer_favorites_own_read on public.customer_favorites
  for select to authenticated
  using ((select auth.uid()) = customer_id);

revoke all on public.customer_addresses, public.customer_favorites from anon, authenticated;
grant select on public.customer_addresses, public.customer_favorites to authenticated;

create function public.expire_pending_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expired_ids uuid[];
begin
  with expired as (
    update public.bookings
    set status = 'cancelled', updated_at = now()
    where status = 'pending'
      and created_at < now() - interval '30 minutes'
    returning id
  )
  select coalesce(array_agg(id), '{}'::uuid[]) into v_expired_ids from expired;

  delete from public.busy_intervals
  where booking_id = any(v_expired_ids);

  return cardinality(v_expired_ids);
end;
$$;

drop function if exists public.set_schedule(integer[]);
create function public.set_schedule(p_windows jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_professional_id uuid;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_windows) <> 'array' or jsonb_array_length(p_windows) > 14 then
    raise exception 'INVALID_SCHEDULE' using errcode = 'P0001';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_windows) as schedule_window(weekday integer, start_minute integer, end_minute integer)
    where weekday not between 0 and 6
      or start_minute not between 0 and 1410
      or end_minute not between 30 and 1440
      or start_minute >= end_minute
      or start_minute % 30 <> 0
      or end_minute % 30 <> 0
  ) then raise exception 'INVALID_SCHEDULE' using errcode = 'P0001'; end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_windows) as first_window(weekday integer, start_minute integer, end_minute integer)
    join jsonb_to_recordset(p_windows) as second_window(weekday integer, start_minute integer, end_minute integer)
      on first_window.weekday = second_window.weekday
      and (first_window.start_minute, first_window.end_minute) <> (second_window.start_minute, second_window.end_minute)
      and first_window.start_minute < second_window.end_minute
      and second_window.start_minute < first_window.end_minute
  ) then raise exception 'INVALID_SCHEDULE' using errcode = 'P0001'; end if;

  select id into v_professional_id
  from public.professionals
  where user_id = v_user_id
  for update;
  if not found then raise exception 'PROFESSIONAL_NOT_FOUND' using errcode = 'P0001'; end if;

  if exists (
    select 1
    from public.bookings booking
    where booking.professional_id = v_professional_id
      and booking.status in ('pending', 'confirmed', 'in_progress')
      and booking.starts_at > now()
      and not exists (
        select 1
        from jsonb_to_recordset(p_windows) as schedule_window(weekday integer, start_minute integer, end_minute integer)
        where schedule_window.weekday = extract(dow from booking.starts_at at time zone 'America/Sao_Paulo')::integer
          and extract(hour from booking.starts_at at time zone 'America/Sao_Paulo')::integer * 60
            + extract(minute from booking.starts_at at time zone 'America/Sao_Paulo')::integer >= schedule_window.start_minute
          and extract(hour from booking.ends_at at time zone 'America/Sao_Paulo')::integer * 60
            + extract(minute from booking.ends_at at time zone 'America/Sao_Paulo')::integer <= schedule_window.end_minute
      )
  ) then raise exception 'SCHEDULE_CONFLICT' using errcode = 'P0001'; end if;

  delete from public.weekly_schedules where professional_id = v_professional_id;
  insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
  select v_professional_id, weekday, start_minute, end_minute
  from jsonb_to_recordset(p_windows) as schedule_window(weekday integer, start_minute integer, end_minute integer);
end;
$$;

create function public.save_customer_address(
  p_label text,
  p_address text,
  p_neighborhood text,
  p_latitude numeric,
  p_longitude numeric,
  p_notes text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_address_id uuid;
  v_is_default boolean;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if char_length(trim(p_label)) not between 2 and 40
    or char_length(trim(p_address)) not between 8 and 300
    or char_length(coalesce(trim(p_notes), '')) > 1000
    or (p_latitude is null) <> (p_longitude is null)
    or p_latitude not between -90 and 90
    or p_longitude not between -180 and 180
    or not exists (
      select 1 from public.administrative_regions
      where name = p_neighborhood and active
    )
  then raise exception 'INVALID_ADDRESS' using errcode = 'P0001'; end if;

  select not exists (
    select 1 from public.customer_addresses where customer_id = v_user_id
  ) into v_is_default;

  insert into public.customer_addresses (
    customer_id, label, address, neighborhood, latitude, longitude, notes, is_default
  ) values (
    v_user_id, trim(p_label), trim(p_address), p_neighborhood,
    p_latitude, p_longitude, coalesce(trim(p_notes), ''), v_is_default
  ) on conflict (customer_id, label) do update set
    address = excluded.address,
    neighborhood = excluded.neighborhood,
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    notes = excluded.notes,
    updated_at = now()
  returning id into v_address_id;
  return v_address_id;
end;
$$;

create function public.toggle_customer_favorite(p_service_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.professional_services where id = p_service_id) then
    raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001';
  end if;
  delete from public.customer_favorites
  where customer_id = v_user_id and professional_service_id = p_service_id;
  if found then return false; end if;
  insert into public.customer_favorites (customer_id, professional_service_id)
  values (v_user_id, p_service_id);
  return true;
end;
$$;

create function public.reschedule_booking(
  p_booking_id uuid,
  p_starts_at timestamptz,
  p_customer_name text,
  p_neighborhood text,
  p_address text,
  p_notes text,
  p_request_id uuid,
  p_location_latitude numeric,
  p_location_longitude numeric
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_new_booking_id uuid;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  perform public.expire_pending_bookings();
  select * into v_booking
  from public.bookings
  where id = p_booking_id and customer_id = v_user_id
  for update;
  if not found or v_booking.status not in ('pending', 'confirmed') or v_booking.starts_at <= now() then
    raise exception 'RESCHEDULE_NOT_AVAILABLE' using errcode = 'P0001';
  end if;

  perform public.change_booking_status(p_booking_id, 'cancelled');
  v_new_booking_id := public.create_booking(
    v_booking.professional_service_id,
    p_starts_at,
    p_neighborhood,
    p_customer_name,
    p_address,
    p_notes,
    p_request_id,
    p_location_latitude,
    p_location_longitude
  );
  update public.bookings
  set rescheduled_from_id = p_booking_id
  where id = v_new_booking_id;
  return v_new_booking_id;
end;
$$;

revoke all on function public.expire_pending_bookings() from public, anon;
revoke all on function public.set_schedule(jsonb) from public, anon;
revoke all on function public.save_customer_address(text, text, text, numeric, numeric, text) from public, anon;
revoke all on function public.toggle_customer_favorite(uuid) from public, anon;
revoke all on function public.reschedule_booking(uuid, timestamptz, text, text, text, text, uuid, numeric, numeric) from public, anon;
grant execute on function public.expire_pending_bookings() to authenticated;
grant execute on function public.set_schedule(jsonb) to authenticated;
grant execute on function public.save_customer_address(text, text, text, numeric, numeric, text) to authenticated;
grant execute on function public.toggle_customer_favorite(uuid) to authenticated;
grant execute on function public.reschedule_booking(uuid, timestamptz, text, text, text, text, uuid, numeric, numeric) to authenticated;

commit;
