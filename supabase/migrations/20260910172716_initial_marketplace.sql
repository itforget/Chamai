-- Chamaí MVP: marketplace e agenda transacional para Brasília–DF.
create extension if not exists btree_gist with schema extensions;

create table public.professionals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 3 and 80),
  category text not null check (category in ('limpeza', 'eletrica', 'hidraulica', 'montagem', 'jardinagem', 'pets')),
  service_title text not null check (char_length(service_title) between 5 and 100),
  bio text not null check (char_length(bio) between 20 and 1200),
  neighborhoods text[] not null check (cardinality(neighborhoods) between 1 and 8),
  price_cents integer not null check (price_cents between 1000 and 500000),
  duration_minutes smallint not null check (duration_minutes between 30 and 480 and duration_minutes % 30 = 0),
  buffer_minutes smallint not null default 60 check (buffer_minutes between 0 and 180 and buffer_minutes % 30 = 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.weekly_schedules (
  id bigint generated always as identity primary key,
  professional_id uuid not null references public.professionals(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_minute smallint not null check (start_minute between 0 and 1410 and start_minute % 30 = 0),
  end_minute smallint not null check (end_minute between 30 and 1440 and end_minute % 30 = 0),
  created_at timestamptz not null default now(),
  constraint weekly_schedules_valid_window check (start_minute < end_minute),
  constraint weekly_schedules_unique_window unique (professional_id, weekday, start_minute, end_minute)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  professional_id uuid not null references public.professionals(id),
  customer_id uuid not null references auth.users(id),
  professional_name text not null,
  service_title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  price_cents integer not null check (price_cents > 0),
  neighborhood text not null,
  address text not null check (char_length(address) between 8 and 300),
  notes text not null default '' check (char_length(notes) <= 1000),
  status text not null default 'confirmed' check (status in ('confirmed', 'in_progress', 'completed', 'cancelled')),
  review_rating smallint check (review_rating between 1 and 5),
  review_text text check (char_length(review_text) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_valid_interval check (starts_at < ends_at),
  constraint bookings_idempotency unique (customer_id, request_id)
);

create table public.busy_intervals (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals(id) on delete cascade,
  booking_id uuid unique references public.bookings(id) on delete cascade,
  kind text not null check (kind in ('booking', 'manual')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint busy_intervals_valid_interval check (starts_at < ends_at),
  constraint busy_intervals_kind_reference check (
    (kind = 'booking' and booking_id is not null) or
    (kind = 'manual' and booking_id is null)
  ),
  constraint busy_intervals_no_overlap exclude using gist (
    professional_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  professional_id uuid not null references public.professionals(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  review text not null default '' check (char_length(review) <= 1000),
  created_at timestamptz not null default now()
);

create index professionals_category_active_idx on public.professionals (category, active) where active;
create index professionals_neighborhoods_idx on public.professionals using gin (neighborhoods) where active;
create index weekly_schedules_professional_weekday_idx on public.weekly_schedules (professional_id, weekday);
create index bookings_customer_start_idx on public.bookings (customer_id, starts_at desc);
create index bookings_professional_start_idx on public.bookings (professional_id, starts_at desc);
create index bookings_active_start_idx on public.bookings (starts_at) where status in ('confirmed', 'in_progress');
create index busy_intervals_ends_at_idx on public.busy_intervals (ends_at);
create index reviews_professional_idx on public.reviews (professional_id, created_at desc);

alter table public.professionals enable row level security;
alter table public.weekly_schedules enable row level security;
alter table public.bookings enable row level security;
alter table public.busy_intervals enable row level security;
alter table public.reviews enable row level security;

create policy professionals_public_read on public.professionals for select
  to anon, authenticated
  using (active or (select auth.uid()) = user_id);

create policy weekly_schedules_public_read on public.weekly_schedules for select
  to anon, authenticated
  using (exists (
    select 1 from public.professionals p
    where p.id = professional_id and (p.active or p.user_id = (select auth.uid()))
  ));

-- Intervalos ocupados não contêm endereço nem identidade do cliente.
create policy busy_intervals_public_read on public.busy_intervals for select
  to anon, authenticated
  using (exists (
    select 1 from public.professionals p
    where p.id = professional_id and (p.active or p.user_id = (select auth.uid()))
  ));

create policy bookings_parties_read on public.bookings for select
  to authenticated
  using (
    customer_id = (select auth.uid()) or
    exists (select 1 from public.professionals p where p.id = professional_id and p.user_id = (select auth.uid()))
  );

create policy reviews_public_read on public.reviews for select
  to anon, authenticated
  using (true);

-- Novos projetos Supabase podem exigir concessões explícitas para a Data API.
revoke all on public.professionals, public.weekly_schedules, public.bookings, public.busy_intervals, public.reviews from anon, authenticated;
grant select on public.professionals, public.weekly_schedules, public.busy_intervals, public.reviews to anon, authenticated;
grant select on public.bookings to authenticated;
grant usage, select on sequence public.weekly_schedules_id_seq to authenticated;

create or replace function public.create_booking(
  p_professional_id uuid,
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
  v_professional public.professionals%rowtype;
  v_booking_id uuid;
  v_ends_at timestamptz;
  v_busy_ends_at timestamptz;
  v_local timestamp;
  v_weekday integer;
  v_start_minute integer;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;

  select * into v_professional
  from public.professionals
  where id = p_professional_id and active
  for update;
  if not found then raise exception 'PROFESSIONAL_NOT_FOUND' using errcode = 'P0001'; end if;

  select id into v_booking_id
  from public.bookings
  where customer_id = v_user_id and request_id = p_request_id;
  if found then return v_booking_id; end if;

  if v_professional.user_id = v_user_id then raise exception 'OWN_BOOKING' using errcode = 'P0001'; end if;
  if not (p_neighborhood = any(v_professional.neighborhoods)) then raise exception 'AREA_NOT_SERVED' using errcode = 'P0001'; end if;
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
    select 1 from public.weekly_schedules s
    where s.professional_id = v_professional.id
      and s.weekday = v_weekday
      and v_start_minute >= s.start_minute
      and v_start_minute + v_professional.duration_minutes <= s.end_minute
  ) then raise exception 'OUTSIDE_SCHEDULE' using errcode = 'P0001'; end if;

  v_ends_at := p_starts_at + make_interval(mins => v_professional.duration_minutes);
  v_busy_ends_at := v_ends_at + make_interval(mins => v_professional.buffer_minutes);
  v_booking_id := gen_random_uuid();

  insert into public.bookings (
    id, request_id, professional_id, customer_id, professional_name, service_title,
    starts_at, ends_at, price_cents, neighborhood, address, notes
  ) values (
    v_booking_id, p_request_id, v_professional.id, v_user_id, v_professional.display_name, v_professional.service_title,
    p_starts_at, v_ends_at, v_professional.price_cents, p_neighborhood, trim(p_address), coalesce(trim(p_notes), '')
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

create or replace function public.change_booking_status(p_booking_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_professional_user uuid;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if p_status not in ('cancelled', 'in_progress', 'completed') then raise exception 'INVALID_TRANSITION' using errcode = 'P0001'; end if;

  select * into v_booking
  from public.bookings
  where id = p_booking_id
  for update;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = 'P0001'; end if;
  select user_id into v_professional_user
  from public.professionals
  where id = v_booking.professional_id;

  if p_status = 'cancelled' then
    if v_booking.status <> 'confirmed'
      or (v_user_id <> v_booking.customer_id and v_user_id <> v_professional_user)
      or (v_user_id = v_booking.customer_id and now() >= v_booking.starts_at)
    then raise exception 'INVALID_TRANSITION' using errcode = 'P0001'; end if;
    delete from public.busy_intervals where booking_id = v_booking.id;
  elsif p_status = 'in_progress' then
    if v_user_id <> v_professional_user or v_booking.status <> 'confirmed' or now() < v_booking.starts_at - interval '15 minutes'
    then raise exception 'INVALID_TRANSITION' using errcode = 'P0001'; end if;
  elsif p_status = 'completed' then
    if v_user_id <> v_professional_user or v_booking.status <> 'in_progress'
    then raise exception 'INVALID_TRANSITION' using errcode = 'P0001'; end if;
  end if;

  update public.bookings set status = p_status, updated_at = now() where id = v_booking.id;
end;
$$;

create or replace function public.review_booking(p_booking_id uuid, p_rating integer, p_review text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.bookings%rowtype;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if p_rating not between 1 and 5 or char_length(coalesce(p_review, '')) > 1000 then
    raise exception 'INVALID_REVIEW' using errcode = 'P0001';
  end if;
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or v_booking.customer_id <> v_user_id or v_booking.status <> 'completed' or v_booking.review_rating is not null then
    raise exception 'INVALID_REVIEW' using errcode = 'P0001';
  end if;
  insert into public.reviews (booking_id, professional_id, customer_id, rating, review)
  values (v_booking.id, v_booking.professional_id, v_user_id, p_rating, coalesce(trim(p_review), ''));
  update public.bookings set review_rating = p_rating, review_text = coalesce(trim(p_review), ''), updated_at = now()
  where id = v_booking.id;
end;
$$;

create or replace function public.register_professional(
  p_name text,
  p_category text,
  p_title text,
  p_bio text,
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
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if char_length(trim(p_name)) not between 3 and 80
    or p_category not in ('limpeza', 'eletrica', 'hidraulica', 'montagem', 'jardinagem', 'pets')
    or char_length(trim(p_title)) not between 5 and 100
    or char_length(trim(p_bio)) not between 20 and 1200
    or p_price not between 1000 and 500000
    or p_duration not between 30 and 480 or p_duration % 30 <> 0
    or cardinality(p_neighborhoods) not between 1 and 8
    or not (p_neighborhoods <@ array['Asa Norte','Asa Sul','Águas Claras','Guará','Sudoeste','Lago Norte','Lago Sul','Taguatinga']::text[])
  then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;

  insert into public.professionals (user_id, display_name, category, service_title, bio, neighborhoods, price_cents, duration_minutes)
  values (v_user_id, trim(p_name), p_category, trim(p_title), trim(p_bio), p_neighborhoods, p_price, p_duration)
  on conflict (user_id) do update set
    display_name = excluded.display_name, category = excluded.category, service_title = excluded.service_title,
    bio = excluded.bio, neighborhoods = excluded.neighborhoods, price_cents = excluded.price_cents,
    duration_minutes = excluded.duration_minutes, active = true, updated_at = now()
  returning id into v_professional_id;

  if not exists (select 1 from public.weekly_schedules where professional_id = v_professional_id) then
    insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
    select v_professional_id, day, 480, 1080 from generate_series(1, 6) day;
  end if;
  return v_professional_id;
end;
$$;

create or replace function public.set_schedule(p_weekdays integer[])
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
  if coalesce(cardinality(p_weekdays), 0) > 7 or exists (select 1 from unnest(coalesce(p_weekdays, '{}'::integer[])) d where d not between 0 and 6)
  then raise exception 'INVALID_SCHEDULE' using errcode = 'P0001'; end if;
  select id into v_professional_id from public.professionals where user_id = v_user_id for update;
  if not found then raise exception 'PROFESSIONAL_NOT_FOUND' using errcode = 'P0001'; end if;
  if exists (
    select 1 from public.bookings b
    where b.professional_id = v_professional_id and b.status in ('confirmed', 'in_progress') and b.starts_at > now()
      and not (extract(dow from b.starts_at at time zone 'America/Sao_Paulo')::integer = any(coalesce(p_weekdays, '{}'::integer[])))
  ) then raise exception 'SCHEDULE_CONFLICT' using errcode = 'P0001'; end if;
  delete from public.weekly_schedules where professional_id = v_professional_id;
  insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
  select v_professional_id, d, 480, 1080 from (select distinct unnest(coalesce(p_weekdays, '{}'::integer[])) d) days;
end;
$$;

create or replace function public.set_day_block(p_day date, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_professional_id uuid;
  v_start timestamptz := p_day::timestamp at time zone 'America/Sao_Paulo';
  v_end timestamptz := (p_day + 1)::timestamp at time zone 'America/Sao_Paulo';
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if p_day < (now() at time zone 'America/Sao_Paulo')::date or p_day > (now() at time zone 'America/Sao_Paulo')::date + 60
  then raise exception 'INVALID_SCHEDULE' using errcode = 'P0001'; end if;
  select id into v_professional_id from public.professionals where user_id = v_user_id for update;
  if not found then raise exception 'PROFESSIONAL_NOT_FOUND' using errcode = 'P0001'; end if;
  if not p_blocked then
    delete from public.busy_intervals
    where professional_id = v_professional_id and kind = 'manual' and starts_at = v_start and ends_at = v_end;
    return;
  end if;
  if exists (
    select 1 from public.busy_intervals
    where professional_id = v_professional_id and tstzrange(starts_at, ends_at, '[)') && tstzrange(v_start, v_end, '[)')
  ) then raise exception 'SCHEDULE_CONFLICT' using errcode = 'P0001'; end if;
  insert into public.busy_intervals (professional_id, kind, starts_at, ends_at)
  values (v_professional_id, 'manual', v_start, v_end);
end;
$$;

revoke all on function public.create_booking(uuid, timestamptz, text, text, text, uuid) from public, anon;
revoke all on function public.change_booking_status(uuid, text) from public, anon;
revoke all on function public.review_booking(uuid, integer, text) from public, anon;
revoke all on function public.register_professional(text, text, text, text, integer, integer, text[]) from public, anon;
revoke all on function public.set_schedule(integer[]) from public, anon;
revoke all on function public.set_day_block(date, boolean) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, text, text, text, uuid) to authenticated;
grant execute on function public.change_booking_status(uuid, text) to authenticated;
grant execute on function public.review_booking(uuid, integer, text) to authenticated;
grant execute on function public.register_professional(text, text, text, text, integer, integer, text[]) to authenticated;
grant execute on function public.set_schedule(integer[]) to authenticated;
grant execute on function public.set_day_block(date, boolean) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'busy_intervals') then
      alter publication supabase_realtime add table public.busy_intervals;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bookings') then
      alter publication supabase_realtime add table public.bookings;
    end if;
  end if;
end;
$$;
