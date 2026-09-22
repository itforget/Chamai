begin;

alter table public.bookings
  add column customer_phone text
  check (customer_phone is null or customer_phone ~ '^[0-9]{10,11}$');

update public.bookings booking
set customer_phone = profile.phone
from public.user_profiles profile
where profile.id = booking.customer_id
  and profile.phone ~ '^[0-9]{10,11}$';

create function public.save_customer_profile(
  p_first_name text,
  p_last_name text,
  p_birth_date date,
  p_phone text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  if char_length(trim(p_first_name)) not between 2 and 50
    or char_length(trim(p_last_name)) not between 2 and 80
    or p_birth_date is null
    or p_birth_date not between current_date - interval '100 years'
      and current_date - interval '18 years'
    or v_phone !~ '^[0-9]{10,11}$'
  then
    raise exception 'INVALID_CUSTOMER_DATA' using errcode = 'P0001';
  end if;

  insert into public.user_profiles (
    id, first_name, last_name, birth_date, phone, updated_at
  ) values (
    v_user_id, trim(p_first_name), trim(p_last_name), p_birth_date, v_phone, now()
  )
  on conflict (id) do update set
    first_name = excluded.first_name,
    last_name = excluded.last_name,
    birth_date = excluded.birth_date,
    phone = excluded.phone,
    updated_at = now();
end;
$$;

revoke all on function public.save_customer_profile(text, text, date, text)
  from public, anon;
grant execute on function public.save_customer_profile(text, text, date, text)
  to authenticated;

create function private.sync_open_booking_customer_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.bookings
  set customer_name = case
        when new.first_name is not null and new.last_name is not null
          then trim(new.first_name) || ' ' || trim(new.last_name)
        else customer_name
      end,
      customer_phone = new.phone,
      updated_at = now()
  where customer_id = new.id
    and status in ('pending', 'confirmed', 'in_progress');
  return new;
end;
$$;

revoke all on function private.sync_open_booking_customer_contact()
  from public, anon, authenticated;
create trigger user_profile_sync_open_booking_contact
  after update of first_name, last_name, phone on public.user_profiles
  for each row
  when (
    old.first_name is distinct from new.first_name
    or old.last_name is distinct from new.last_name
    or old.phone is distinct from new.phone
  )
  execute function private.sync_open_booking_customer_contact();

drop function public.reschedule_booking(
  uuid, timestamptz, text, text, text, text, uuid, numeric, numeric
);
drop function public.create_booking(
  uuid, timestamptz, text, text, text, text, uuid, numeric, numeric
);

create function public.create_booking(
  p_service_id uuid,
  p_starts_at timestamptz,
  p_neighborhood text,
  p_customer_name text,
  p_customer_phone text,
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
  v_customer_phone text := regexp_replace(
    coalesce(p_customer_phone, ''), '[^0-9]', '', 'g'
  );
  v_local timestamp;
  v_weekday integer;
  v_start_minute integer;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  if v_customer_phone !~ '^[0-9]{10,11}$' then
    raise exception 'CUSTOMER_PHONE_REQUIRED' using errcode = 'P0001';
  end if;
  if (p_location_latitude is null) <> (p_location_longitude is null)
    or p_location_latitude not between -90 and 90
    or p_location_longitude not between -180 and 180
  then
    raise exception 'INVALID_BOOKING_LOCATION' using errcode = 'P0001';
  end if;

  select service.* into v_service
  from public.professional_services service
  join public.professionals professional
    on professional.id = service.professional_id
  where service.id = p_service_id
    and service.status = 'active'
    and professional.active
  for update of service, professional;
  if not found then
    raise exception 'SERVICE_NOT_AVAILABLE' using errcode = 'P0001';
  end if;

  select * into v_professional
  from public.professionals
  where id = v_service.professional_id;

  select id into v_booking_id
  from public.bookings
  where customer_id = v_user_id and request_id = p_request_id;
  if found then return v_booking_id; end if;

  if v_professional.user_id = v_user_id then
    raise exception 'OWN_BOOKING' using errcode = 'P0001';
  end if;
  if not exists (
    select 1
    from public.professional_service_regions
    where professional_service_id = v_service.id
      and region_name = p_neighborhood
  ) then
    raise exception 'AREA_NOT_SERVED' using errcode = 'P0001';
  end if;
  if char_length(trim(p_customer_name)) not between 3 and 120
    or char_length(trim(p_address)) not between 8 and 300
    or char_length(coalesce(p_notes, '')) > 1000
  then
    raise exception 'INVALID_BOOKING_DATA' using errcode = 'P0001';
  end if;
  if p_starts_at <= clock_timestamp()
    or p_starts_at > now() + interval '60 days'
  then
    raise exception 'OUTSIDE_SCHEDULE' using errcode = 'P0001';
  end if;

  v_local := p_starts_at at time zone 'America/Sao_Paulo';
  v_weekday := extract(dow from v_local)::integer;
  v_start_minute := extract(hour from v_local)::integer * 60
    + extract(minute from v_local)::integer;
  if extract(second from v_local) <> 0 or (v_start_minute % 30) <> 0 then
    raise exception 'OUTSIDE_SCHEDULE' using errcode = 'P0001';
  end if;
  if not exists (
    select 1
    from public.weekly_schedules schedule
    where schedule.professional_id = v_professional.id
      and schedule.weekday = v_weekday
      and v_start_minute >= schedule.start_minute
      and v_start_minute + v_service.duration_minutes <= schedule.end_minute
  ) then
    raise exception 'OUTSIDE_SCHEDULE' using errcode = 'P0001';
  end if;

  select email into v_customer_email
  from auth.users
  where id = v_user_id;
  if coalesce(char_length(trim(v_customer_email)), 0) = 0 then
    raise exception 'CUSTOMER_EMAIL_REQUIRED' using errcode = 'P0001';
  end if;

  update public.user_profiles
  set phone = v_customer_phone,
      updated_at = now()
  where id = v_user_id;

  v_ends_at := p_starts_at
    + make_interval(mins => v_service.duration_minutes);
  v_busy_ends_at := v_ends_at
    + make_interval(mins => v_service.buffer_minutes);
  v_booking_id := gen_random_uuid();

  insert into public.bookings (
    id, request_id, professional_id, professional_service_id, customer_id,
    customer_name, customer_email, customer_phone, professional_name,
    service_title, starts_at, ends_at, price_cents, neighborhood, address,
    notes, status, location_latitude, location_longitude
  ) values (
    v_booking_id, p_request_id, v_professional.id, v_service.id, v_user_id,
    trim(p_customer_name), trim(v_customer_email), v_customer_phone,
    v_professional.display_name, v_service.title, p_starts_at, v_ends_at,
    v_service.price_cents, p_neighborhood, trim(p_address),
    coalesce(trim(p_notes), ''), 'pending', p_location_latitude,
    p_location_longitude
  );

  begin
    insert into public.busy_intervals (
      professional_id, booking_id, kind, starts_at, ends_at
    ) values (
      v_professional.id, v_booking_id, 'booking', p_starts_at, v_busy_ends_at
    );
  exception when exclusion_violation then
    raise exception 'SLOT_UNAVAILABLE' using errcode = 'P0001';
  end;
  return v_booking_id;
end;
$$;

create function public.reschedule_booking(
  p_booking_id uuid,
  p_starts_at timestamptz,
  p_customer_name text,
  p_customer_phone text,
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
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  perform public.expire_pending_bookings();
  select * into v_booking
  from public.bookings
  where id = p_booking_id and customer_id = v_user_id
  for update;
  if not found
    or v_booking.status not in ('pending', 'confirmed')
    or v_booking.starts_at <= now()
  then
    raise exception 'RESCHEDULE_NOT_AVAILABLE' using errcode = 'P0001';
  end if;

  perform public.change_booking_status(p_booking_id, 'cancelled');
  v_new_booking_id := public.create_booking(
    v_booking.professional_service_id,
    p_starts_at,
    p_neighborhood,
    p_customer_name,
    p_customer_phone,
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

revoke all on function public.create_booking(
  uuid, timestamptz, text, text, text, text, text, uuid, numeric, numeric
) from public, anon;
grant execute on function public.create_booking(
  uuid, timestamptz, text, text, text, text, text, uuid, numeric, numeric
) to authenticated;
revoke all on function public.reschedule_booking(
  uuid, timestamptz, text, text, text, text, text, uuid, numeric, numeric
) from public, anon;
grant execute on function public.reschedule_booking(
  uuid, timestamptz, text, text, text, text, text, uuid, numeric, numeric
) to authenticated;

create or replace function private.enqueue_booking_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_professional_email text;
  v_payload jsonb;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then return new; end if;
    v_kind := 'requested';
  elsif new.status is distinct from old.status
    and new.status in ('confirmed', 'cancelled')
  then
    v_kind := new.status;
  else
    return new;
  end if;

  select auth_user.email into v_professional_email
  from public.professionals professional
  join auth.users auth_user on auth_user.id = professional.user_id
  where professional.id = new.professional_id;

  v_payload := jsonb_build_object(
    'serviceTitle', new.service_title,
    'professionalName', new.professional_name,
    'customerName', new.customer_name,
    'customerPhone', new.customer_phone,
    'startsAt', new.starts_at,
    'reason', new.cancellation_reason
  );

  if v_kind in ('requested', 'cancelled')
    and nullif(v_professional_email, '') is not null
  then
    insert into public.booking_notifications (
      booking_id, kind, recipient_email, payload
    ) values (
      new.id, v_kind, v_professional_email, v_payload
    ) on conflict do nothing;
  end if;
  if v_kind in ('confirmed', 'cancelled')
    and nullif(new.customer_email, '') is not null
  then
    insert into public.booking_notifications (
      booking_id, kind, recipient_email, payload
    ) values (
      new.id, v_kind, new.customer_email, v_payload
    ) on conflict do nothing;
  end if;
  return new;
end;
$$;

update public.booking_notifications notification
set payload = notification.payload || jsonb_build_object(
  'customerPhone', booking.customer_phone
)
from public.bookings booking
where booking.id = notification.booking_id
  and notification.kind = 'requested'
  and notification.status in ('pending', 'processing')
  and booking.customer_phone is not null;

commit;
