begin;

alter table public.bookings
  add column location_latitude numeric(8, 6),
  add column location_longitude numeric(9, 6),
  add constraint bookings_location_coordinates_check check (
    (location_latitude is null and location_longitude is null)
    or (
      location_latitude between -90 and 90
      and location_longitude between -180 and 180
    )
  );

alter table public.professionals
  add column avatar_path text;

create table public.professional_gallery_images (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references public.professionals(id) on delete cascade,
  storage_path text not null unique,
  sort_order smallint not null default 0 check (sort_order between 0 and 5),
  created_at timestamptz not null default now()
);

create index professional_gallery_images_professional_sort_idx
  on public.professional_gallery_images (professional_id, sort_order, created_at);

alter table public.professional_gallery_images enable row level security;

create policy professional_gallery_images_public_read
  on public.professional_gallery_images
  for select
  to anon, authenticated
  using (true);

revoke all on table public.professional_gallery_images from anon, authenticated;
grant select on table public.professional_gallery_images to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'professional-media',
  'professional-media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy professional_media_upload_own_folder
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'professional-media'
    and split_part(name, '/', 1) = (select auth.uid()::text)
    and split_part(name, '/', 2) in ('avatar', 'gallery')
    and lower(substring(name from '\.([^.]+)$')) in ('jpg', 'jpeg', 'png', 'webp')
  );

create policy professional_media_delete_own_files
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'professional-media'
    and owner_id = (select auth.uid()::text)
  );

create function public.create_booking(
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
    select 1 from public.professional_regions
    where professional_id = v_professional.id and region_name = p_neighborhood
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

create function public.save_professional_profile(
  p_first_name text,
  p_last_name text,
  p_birth_date date,
  p_phone text,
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
  if char_length(trim(p_first_name)) not between 2 and 50
    or char_length(trim(p_last_name)) not between 2 and 80
    or p_birth_date not between current_date - interval '100 years' and current_date - interval '18 years'
    or trim(p_phone) !~ '^[0-9]{10,11}$'
    or char_length(trim(p_name)) not between 3 and 80
    or coalesce(cardinality(p_neighborhoods), 0) < 1
    or cardinality(p_neighborhoods) <> (select count(distinct region_name) from unnest(p_neighborhoods) region_name)
    or exists (
      select 1
      from unnest(p_neighborhoods) region_name
      left join public.administrative_regions region on region.name = region_name and region.active
      where region.name is null
    )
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

create function public.save_professional_avatar(p_storage_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_old_path text;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  if p_storage_path !~ ('^' || v_user_id::text || '/avatar/[a-z0-9-]+\.(jpg|jpeg|png|webp)$')
    or not exists (
      select 1 from storage.objects
      where bucket_id = 'professional-media'
        and name = p_storage_path
        and owner_id = v_user_id::text
    )
  then raise exception 'INVALID_MEDIA_PATH' using errcode = 'P0001'; end if;

  select avatar_path into v_old_path
  from public.professionals
  where user_id = v_user_id;
  if not found then raise exception 'PROFESSIONAL_ACCOUNT_REQUIRED' using errcode = 'P0001'; end if;
  update public.professionals
  set avatar_path = p_storage_path, updated_at = now()
  where user_id = v_user_id;
  return v_old_path;
end;
$$;

create function public.add_professional_gallery_image(p_storage_path text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_professional_id uuid;
  v_image_id uuid;
  v_count integer;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  select id into v_professional_id
  from public.professionals
  where user_id = v_user_id
  for update;
  if not found then raise exception 'PROFESSIONAL_ACCOUNT_REQUIRED' using errcode = 'P0001'; end if;
  if p_storage_path !~ ('^' || v_user_id::text || '/gallery/[a-z0-9-]+\.(jpg|jpeg|png|webp)$')
    or not exists (
      select 1 from storage.objects
      where bucket_id = 'professional-media'
        and name = p_storage_path
        and owner_id = v_user_id::text
    )
  then raise exception 'INVALID_MEDIA_PATH' using errcode = 'P0001'; end if;

  select count(*) into v_count
  from public.professional_gallery_images
  where professional_id = v_professional_id;
  if v_count >= 6 then raise exception 'GALLERY_LIMIT_REACHED' using errcode = 'P0001'; end if;

  insert into public.professional_gallery_images (professional_id, storage_path, sort_order)
  values (v_professional_id, p_storage_path, v_count)
  returning id into v_image_id;
  return v_image_id;
end;
$$;

create function public.delete_professional_gallery_image(p_image_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_storage_path text;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;
  delete from public.professional_gallery_images image
  using public.professionals professional
  where image.id = p_image_id
    and professional.id = image.professional_id
    and professional.user_id = v_user_id
  returning image.storage_path into v_storage_path;
  if not found then raise exception 'GALLERY_IMAGE_NOT_FOUND' using errcode = 'P0001'; end if;
  return v_storage_path;
end;
$$;

revoke all on function public.create_booking(uuid, timestamptz, text, text, text, text, uuid, numeric, numeric) from public, anon;
revoke all on function public.save_professional_profile(text, text, date, text, text, text[]) from public, anon;
revoke all on function public.save_professional_avatar(text) from public, anon;
revoke all on function public.add_professional_gallery_image(text) from public, anon;
revoke all on function public.delete_professional_gallery_image(uuid) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, text, text, text, text, uuid, numeric, numeric) to authenticated;
grant execute on function public.save_professional_profile(text, text, date, text, text, text[]) to authenticated;
grant execute on function public.save_professional_avatar(text) to authenticated;
grant execute on function public.add_professional_gallery_image(text) to authenticated;
grant execute on function public.delete_professional_gallery_image(uuid) to authenticated;

commit;
