-- Uma identidade pode contratar serviços e também manter um perfil profissional.
begin;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.create_booking(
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

create or replace function public.save_professional_profile(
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

create or replace function public.save_professional_service(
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
  if not found then raise exception 'PROFESSIONAL_ACCOUNT_REQUIRED' using errcode = 'P0001'; end if;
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

alter table public.user_profiles drop column account_type;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.create_booking(uuid, timestamptz, text, text, text, uuid) from public, anon;
revoke all on function public.save_professional_profile(text, text[]) from public, anon;
revoke all on function public.save_professional_service(uuid, text, text, text, integer, integer) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, text, text, text, uuid) to authenticated;
grant execute on function public.save_professional_profile(text, text[]) to authenticated;
grant execute on function public.save_professional_service(uuid, text, text, text, integer, integer) to authenticated;

commit;
