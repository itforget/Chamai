begin;

-- O horário reservado organiza a agenda, mas não impede o profissional de
-- registrar o início real de um atendimento já confirmado.
create or replace function public.change_booking_status(p_booking_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $body$
declare
  v_user uuid := auth.uid();
  v_booking public.bookings%rowtype;
  v_owner uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_status = 'cancelled' then
    perform public.cancel_booking(p_booking_id, '');
    return;
  end if;
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;
  select user_id into v_owner from public.professionals where id = v_booking.professional_id;
  if v_user <> v_owner then raise exception 'INVALID_TRANSITION'; end if;
  if p_status = 'confirmed' then
    if v_booking.status <> 'pending' or v_booking.starts_at <= now()
      or v_booking.created_at <= now() - interval '30 minutes' then
      raise exception 'INVALID_TRANSITION';
    end if;
  elsif p_status = 'in_progress' then
    if v_booking.status <> 'confirmed' then
      raise exception 'INVALID_TRANSITION';
    end if;
  elsif p_status = 'completed' then
    if v_booking.status <> 'in_progress' then raise exception 'INVALID_TRANSITION'; end if;
  else
    raise exception 'INVALID_TRANSITION';
  end if;
  update public.bookings set status = p_status, updated_at = now() where id = p_booking_id;
end;
$body$;

revoke all on function public.change_booking_status(uuid, text) from public, anon;
grant execute on function public.change_booking_status(uuid, text) to authenticated;

commit;
