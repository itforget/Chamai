-- Dados privados obrigatórios para ativar um perfil profissional.
begin;

alter table public.user_profiles
  add column first_name text,
  add column last_name text,
  add column cpf text,
  add column birth_date date,
  add column phone text,
  add column updated_at timestamptz not null default now();

create or replace function public.is_valid_cpf(p_value text)
returns boolean
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_cpf text := regexp_replace(p_value, '[^0-9]', '', 'g');
  v_sum integer := 0;
  v_digit integer;
  v_index integer;
begin
  if v_cpf !~ '^[0-9]{11}$' or v_cpf in (
    '00000000000', '11111111111', '22222222222', '33333333333',
    '44444444444', '55555555555', '66666666666', '77777777777',
    '88888888888', '99999999999'
  ) then return false; end if;

  for v_index in 1..9 loop
    v_sum := v_sum + substring(v_cpf from v_index for 1)::integer * (11 - v_index);
  end loop;
  v_digit := (v_sum * 10) % 11;
  if v_digit = 10 then v_digit := 0; end if;
  if v_digit <> substring(v_cpf from 10 for 1)::integer then return false; end if;

  v_sum := 0;
  for v_index in 1..10 loop
    v_sum := v_sum + substring(v_cpf from v_index for 1)::integer * (12 - v_index);
  end loop;
  v_digit := (v_sum * 10) % 11;
  if v_digit = 10 then v_digit := 0; end if;
  return v_digit = substring(v_cpf from 11 for 1)::integer;
end;
$$;

alter table public.user_profiles
  add constraint user_profiles_first_name_check
    check (first_name is null or char_length(first_name) between 2 and 50),
  add constraint user_profiles_last_name_check
    check (last_name is null or char_length(last_name) between 2 and 80),
  add constraint user_profiles_cpf_check
    check (cpf is null or public.is_valid_cpf(cpf)),
  add constraint user_profiles_phone_check
    check (phone is null or phone ~ '^[0-9]{10,11}$');

create unique index user_profiles_cpf_unique_idx
  on public.user_profiles (cpf)
  where cpf is not null;

create or replace function public.complete_professional_registration(
  p_first_name text,
  p_last_name text,
  p_cpf text,
  p_birth_date date,
  p_phone text,
  p_display_name text,
  p_neighborhoods text[]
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
    or coalesce(cardinality(p_neighborhoods), 0) < 1
    or cardinality(p_neighborhoods) <> (select count(distinct region_name) from unnest(p_neighborhoods) region_name)
    or exists (
      select 1
      from unnest(p_neighborhoods) region_name
      left join public.administrative_regions region on region.name = region_name and region.active
      where region.name is null
    )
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

  delete from public.professional_regions where professional_id = v_professional_id;
  insert into public.professional_regions (professional_id, region_name)
  select v_professional_id, region_name from unnest(p_neighborhoods) region_name;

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
  v_neighborhoods text[];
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
  select coalesce(array_agg(region_name), '{}'::text[])
  into v_neighborhoods
  from jsonb_array_elements_text(
    case
      when jsonb_typeof(new.raw_user_meta_data -> 'neighborhoods') = 'array'
        then new.raw_user_meta_data -> 'neighborhoods'
      else '[]'::jsonb
    end
  ) region_name;

  if char_length(v_first_name) not between 2 and 50
    or char_length(v_last_name) not between 2 and 80
    or not public.is_valid_cpf(v_cpf)
    or v_birth_date > current_date - interval '18 years'
    or v_birth_date < current_date - interval '100 years'
    or v_phone !~ '^[0-9]{10,11}$'
    or char_length(v_display_name) not between 3 and 80
    or coalesce(cardinality(v_neighborhoods), 0) < 1
    or cardinality(v_neighborhoods) <> (select count(distinct region_name) from unnest(v_neighborhoods) region_name)
    or exists (
      select 1
      from unnest(v_neighborhoods) region_name
      left join public.administrative_regions region on region.name = region_name and region.active
      where region.name is null
    )
  then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;

  insert into public.user_profiles (id, first_name, last_name, cpf, birth_date, phone)
  values (new.id, v_first_name, v_last_name, v_cpf, v_birth_date, v_phone);
  insert into public.professionals (user_id, display_name)
  values (new.id, v_display_name)
  returning id into v_professional_id;
  insert into public.professional_regions (professional_id, region_name)
  select v_professional_id, region_name from unnest(v_neighborhoods) region_name;
  insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
  select v_professional_id, day, 480, 1080 from generate_series(1, 6) day;
  return new;
exception
  when unique_violation then
    raise exception 'CPF_ALREADY_REGISTERED' using errcode = 'P0001';
end;
$$;

revoke all on function public.is_valid_cpf(text) from public, anon, authenticated;
revoke all on function public.complete_professional_registration(text, text, text, date, text, text, text[]) from public, anon;
grant execute on function public.complete_professional_registration(text, text, text, date, text, text, text[]) to authenticated;

commit;
