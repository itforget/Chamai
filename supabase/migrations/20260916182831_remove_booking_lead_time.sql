-- Permite agendamentos até o instante de início, sem antecedência mínima.
-- CREATE OR REPLACE preserva os privilégios existentes da função.
create or replace function public.create_booking(
  p_service_id uuid,
  p_starts_at timestamptz,
  p_neighborhood text,
  p_customer_name text,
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
  v_service public.professional_services%rowtype;
  v_professional public.professionals%rowtype;
  v_booking_id uuid;
  v_ends_at timestamptz;
  v_busy_ends_at timestamptz;
  v_customer_email text;
  v_local timestamp;
  v_weekday integer;
  v_start_minute integer;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if (p_location_latitude is null) <> (p_location_longitude is null)
    or p_location_latitude not between -90 and 90
    or p_location_longitude not between -180 and 180
  then raise exception 'INVALID_BOOKING_LOCATION' using errcode = 'P0001'; end if;

  select service.* into v_service
  from public.professional_services service
  join public.professionals professional on professional.id = service.professional_id
  where service.id = p_service_id and service.status = 'active' and professional.active
  for update of service, professional;
  if not found then raise exception 'SERVICE_NOT_AVAILABLE' using errcode = 'P0001'; end if;

  select * into v_professional from public.professionals where id = v_service.professional_id;
  select id into v_booking_id from public.bookings
  where customer_id = v_user_id and request_id = p_request_id;
  if found then return v_booking_id; end if;

  if v_professional.user_id = v_user_id then raise exception 'OWN_BOOKING' using errcode = 'P0001'; end if;
  if not exists (
    select 1 from public.professional_service_regions
    where professional_service_id = v_service.id and region_name = p_neighborhood
  ) then raise exception 'AREA_NOT_SERVED' using errcode = 'P0001'; end if;
  if char_length(trim(p_customer_name)) not between 3 and 120
    or char_length(trim(p_address)) not between 8 and 300
    or char_length(coalesce(p_notes, '')) > 1000
  then raise exception 'INVALID_BOOKING_DATA' using errcode = 'P0001'; end if;
  if p_starts_at <= clock_timestamp() or p_starts_at > now() + interval '60 days' then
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

  select email into v_customer_email from auth.users where id = v_user_id;
  if coalesce(char_length(trim(v_customer_email)), 0) = 0 then
    raise exception 'CUSTOMER_EMAIL_REQUIRED' using errcode = 'P0001';
  end if;

  v_ends_at := p_starts_at + make_interval(mins => v_service.duration_minutes);
  v_busy_ends_at := v_ends_at + make_interval(mins => v_service.buffer_minutes);
  v_booking_id := gen_random_uuid();
  insert into public.bookings (
    id, request_id, professional_id, professional_service_id, customer_id,
    customer_name, customer_email, professional_name, service_title,
    starts_at, ends_at, price_cents, neighborhood, address, notes, status,
    location_latitude, location_longitude
  ) values (
    v_booking_id, p_request_id, v_professional.id, v_service.id, v_user_id,
    trim(p_customer_name), trim(v_customer_email), v_professional.display_name, v_service.title,
    p_starts_at, v_ends_at, v_service.price_cents, p_neighborhood, trim(p_address), coalesce(trim(p_notes), ''), 'pending',
    p_location_latitude, p_location_longitude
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
