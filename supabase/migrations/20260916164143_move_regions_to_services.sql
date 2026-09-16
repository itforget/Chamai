begin;

create table public.professional_service_regions (
  professional_service_id uuid not null
    references public.professional_services(id) on delete cascade,
  region_name text not null
    references public.administrative_regions(name) on update cascade,
  created_at timestamptz not null default now(),
  primary key (professional_service_id, region_name)
);

create index professional_service_regions_region_service_idx
  on public.professional_service_regions (region_name, professional_service_id);

-- Mantém a cobertura dos serviços já publicados ao trocar o modelo.
insert into public.professional_service_regions (
  professional_service_id,
  region_name
)
select service.id, region.region_name
from public.professional_services service
join public.professional_regions region
  on region.professional_id = service.professional_id;

alter table public.professional_service_regions enable row level security;

create policy professional_service_regions_public_or_owner_read
  on public.professional_service_regions
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.professional_services service
      join public.professionals professional
        on professional.id = service.professional_id
      where service.id = professional_service_regions.professional_service_id
        and (
          (service.status = 'active' and professional.active)
          or professional.user_id = (select auth.uid())
        )
    )
  );

revoke all on table public.professional_service_regions from anon, authenticated;
grant select on table public.professional_service_regions to anon, authenticated;

drop function public.save_professional_service(uuid, text, text, text, integer, integer);
create function public.save_professional_service(
  p_service_id uuid,
  p_service_type text,
  p_title text,
  p_description text,
  p_price integer,
  p_duration integer,
  p_neighborhoods text[]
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
  select id into v_professional_id
  from public.professionals
  where user_id = v_user_id;
  if not found then raise exception 'PROFESSIONAL_ACCOUNT_REQUIRED' using errcode = 'P0001'; end if;

  if not exists (select 1 from public.service_types where id = p_service_type and active)
    or char_length(trim(p_title)) not between 5 and 100
    or char_length(trim(p_description)) not between 20 and 1200
    or p_price not between 1000 and 500000
    or p_duration not between 30 and 480 or p_duration % 30 <> 0
    or coalesce(cardinality(p_neighborhoods), 0) < 1
    or cardinality(p_neighborhoods) <> (
      select count(distinct region_name) from unnest(p_neighborhoods) region_name
    )
    or exists (
      select 1
      from unnest(p_neighborhoods) region_name
      left join public.administrative_regions region
        on region.name = region_name and region.active
      where region.name is null
    )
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

  delete from public.professional_service_regions
  where professional_service_id = v_result_id;
  insert into public.professional_service_regions (
    professional_service_id,
    region_name
  )
  select v_result_id, region_name from unnest(p_neighborhoods) region_name;

  return v_result_id;
end;
$$;

drop function if exists public.create_booking(uuid, timestamptz, text, text, text, text, uuid);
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

drop function public.save_professional_profile(text, text[]);
drop function public.save_professional_profile(text, text, date, text, text, text[]);
create function public.save_professional_profile(
  p_first_name text,
  p_last_name text,
  p_birth_date date,
  p_phone text,
  p_name text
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
  if char_length(trim(p_first_name)) not between 2 and 50
    or char_length(trim(p_last_name)) not between 2 and 80
    or p_birth_date not between current_date - interval '100 years' and current_date - interval '18 years'
    or trim(p_phone) !~ '^[0-9]{10,11}$'
    or char_length(trim(p_name)) not between 3 and 80
  then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;

  update public.user_profiles
  set first_name = trim(p_first_name),
      last_name = trim(p_last_name),
      birth_date = p_birth_date,
      phone = trim(p_phone),
      updated_at = now()
  where id = v_user_id;

  insert into public.professionals (user_id, display_name)
  values (v_user_id, trim(p_name))
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    active = true,
    updated_at = now()
  returning id into v_professional_id;

  if not exists (select 1 from public.weekly_schedules where professional_id = v_professional_id) then
    insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
    select v_professional_id, day, 480, 1080 from generate_series(1, 6) day;
  end if;

  return v_professional_id;
end;
$$;

drop function public.complete_professional_registration(text, text, text, date, text, text, text[]);
create function public.complete_professional_registration(
  p_first_name text,
  p_last_name text,
  p_cpf text,
  p_birth_date date,
  p_phone text,
  p_display_name text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_professional_id uuid;
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '[^0-9]', '', 'g');
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if char_length(trim(p_first_name)) not between 2 and 50
    or char_length(trim(p_last_name)) not between 2 and 80
    or not public.is_valid_cpf(v_cpf)
    or p_birth_date > current_date - interval '18 years'
    or p_birth_date < current_date - interval '100 years'
    or v_phone !~ '^[0-9]{10,11}$'
    or char_length(trim(p_display_name)) not between 3 and 80
  then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;

  insert into public.user_profiles (id, first_name, last_name, cpf, birth_date, phone, updated_at)
  values (v_user_id, trim(p_first_name), trim(p_last_name), v_cpf, p_birth_date, v_phone, now())
  on conflict (id) do update set
    first_name = excluded.first_name,
    last_name = excluded.last_name,
    cpf = excluded.cpf,
    birth_date = excluded.birth_date,
    phone = excluded.phone,
    updated_at = now();

  insert into public.professionals (user_id, display_name)
  values (v_user_id, trim(p_display_name))
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    active = true,
    updated_at = now()
  returning id into v_professional_id;

  if not exists (select 1 from public.weekly_schedules where professional_id = v_professional_id) then
    insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
    select v_professional_id, day, 480, 1080 from generate_series(1, 6) day;
  end if;
  return v_professional_id;
exception
  when unique_violation then
    raise exception 'CPF_ALREADY_REGISTERED' using errcode = 'P0001';
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_professional_signup boolean := coalesce(new.raw_user_meta_data ->> 'professional_signup', '') = 'true';
  v_first_name text := trim(coalesce(new.raw_user_meta_data ->> 'first_name', ''));
  v_last_name text := trim(coalesce(new.raw_user_meta_data ->> 'last_name', ''));
  v_cpf text := regexp_replace(coalesce(new.raw_user_meta_data ->> 'cpf', ''), '[^0-9]', '', 'g');
  v_birth_date date;
  v_phone text := regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g');
  v_display_name text := trim(coalesce(new.raw_user_meta_data ->> 'professional_name', ''));
  v_professional_id uuid;
begin
  if not v_professional_signup then
    insert into public.user_profiles (id) values (new.id) on conflict (id) do nothing;
    return new;
  end if;

  begin
    v_birth_date := (new.raw_user_meta_data ->> 'birth_date')::date;
  exception when others then
    raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001';
  end;

  if char_length(v_first_name) not between 2 and 50
    or char_length(v_last_name) not between 2 and 80
    or not public.is_valid_cpf(v_cpf)
    or v_birth_date > current_date - interval '18 years'
    or v_birth_date < current_date - interval '100 years'
    or v_phone !~ '^[0-9]{10,11}$'
    or char_length(v_display_name) not between 3 and 80
  then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;

  insert into public.user_profiles (id, first_name, last_name, cpf, birth_date, phone)
  values (new.id, v_first_name, v_last_name, v_cpf, v_birth_date, v_phone);
  insert into public.professionals (user_id, display_name)
  values (new.id, v_display_name)
  returning id into v_professional_id;
  insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
  select v_professional_id, day, 480, 1080 from generate_series(1, 6) day;
  return new;
exception
  when unique_violation then
    raise exception 'CPF_ALREADY_REGISTERED' using errcode = 'P0001';
end;
$$;

revoke all on function public.save_professional_service(uuid, text, text, text, integer, integer, text[]) from public, anon;
revoke all on function public.save_professional_profile(text, text, date, text, text) from public, anon;
revoke all on function public.complete_professional_registration(text, text, text, date, text, text) from public, anon;
grant execute on function public.save_professional_service(uuid, text, text, text, integer, integer, text[]) to authenticated;
grant execute on function public.save_professional_profile(text, text, date, text, text) to authenticated;
grant execute on function public.complete_professional_registration(text, text, text, date, text, text) to authenticated;

drop table public.professional_regions;

commit;
