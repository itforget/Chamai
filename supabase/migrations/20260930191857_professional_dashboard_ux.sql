-- Allow professionals to block specific dates or intervals without changing
-- their recurring weekly schedule. These blocks reuse busy_intervals so the
-- booking engine and exclusion constraint stay consistent.

create or replace function public.add_professional_manual_busy_interval(
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_professional_id uuid;
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = 'P0001';
  end if;

  if p_starts_at >= p_ends_at
     or p_starts_at < now()
     or p_starts_at > now() + interval '60 days'
     or p_ends_at > now() + interval '60 days'
  then
    raise exception 'INVALID_MANUAL_INTERVAL' using errcode = 'P0001';
  end if;

  select id into v_professional_id
  from professionals
  where user_id = v_user_id
  for update;

  if not found then
    raise exception 'PROFESSIONAL_ACCOUNT_REQUIRED' using errcode = 'P0001';
  end if;

  insert into busy_intervals (professional_id, kind, starts_at, ends_at)
  values (v_professional_id, 'manual', p_starts_at, p_ends_at)
  returning id into v_id;

  return v_id;
exception
  when exclusion_violation then
    raise exception 'MANUAL_INTERVAL_CONFLICT' using errcode = 'P0001';
end;
$$;

create or replace function public.delete_professional_manual_busy_interval(
  p_interval_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_deleted integer;
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = 'P0001';
  end if;

  delete from busy_intervals interval
  using professionals professional
  where interval.id = p_interval_id
    and interval.kind = 'manual'
    and professional.id = interval.professional_id
    and professional.user_id = v_user_id;

  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function public.add_professional_manual_busy_interval(timestamptz, timestamptz) from public, anon;
revoke all on function public.delete_professional_manual_busy_interval(uuid) from public, anon;
grant execute on function public.add_professional_manual_busy_interval(timestamptz, timestamptz) to authenticated;
grant execute on function public.delete_professional_manual_busy_interval(uuid) to authenticated;
