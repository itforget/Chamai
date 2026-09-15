begin;

create or replace function public.save_professional_profile(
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

revoke all on function public.save_professional_profile(text, text, date, text, text, text[]) from public, anon;
grant execute on function public.save_professional_profile(text, text, date, text, text, text[]) to authenticated;

commit;
