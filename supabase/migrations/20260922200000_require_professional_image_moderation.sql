begin;

-- Somente o backend, após a moderação, pode publicar imagens neste bucket.
drop policy if exists professional_media_upload_own_folder on storage.objects;

revoke execute on function public.save_professional_avatar(text)
  from authenticated;
revoke execute on function public.add_professional_service_gallery_image(uuid, text)
  from authenticated;

create function public.save_moderated_professional_avatar(
  p_user_id uuid,
  p_storage_path text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_path text;
begin
  if p_storage_path !~ ('^' || p_user_id::text || '/avatar/[a-z0-9-]+\.(jpg|png|webp)$')
    or not exists (
      select 1
      from storage.objects
      where bucket_id = 'professional-media'
        and name = p_storage_path
    )
  then raise exception 'INVALID_MEDIA_PATH' using errcode = 'P0001'; end if;

  select avatar_path into v_old_path
  from public.professionals
  where user_id = p_user_id
  for update;
  if not found then
    raise exception 'PROFESSIONAL_ACCOUNT_REQUIRED' using errcode = 'P0001';
  end if;

  update public.professionals
  set avatar_path = p_storage_path,
      updated_at = now()
  where user_id = p_user_id;

  return v_old_path;
end;
$$;

create function public.add_moderated_professional_service_gallery_image(
  p_user_id uuid,
  p_service_id uuid,
  p_storage_path text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_image_id uuid;
  v_count integer;
begin
  perform 1
  from public.professional_services service
  join public.professionals professional
    on professional.id = service.professional_id
  where service.id = p_service_id
    and professional.user_id = p_user_id
  for update of service;
  if not found then
    raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001';
  end if;

  if p_storage_path !~ ('^' || p_user_id::text || '/gallery/[a-z0-9-]+\.(jpg|png|webp)$')
    or not exists (
      select 1
      from storage.objects
      where bucket_id = 'professional-media'
        and name = p_storage_path
    )
  then raise exception 'INVALID_MEDIA_PATH' using errcode = 'P0001'; end if;

  select count(*) into v_count
  from public.professional_service_gallery_images
  where professional_service_id = p_service_id;
  if v_count >= 6 then
    raise exception 'GALLERY_LIMIT_REACHED' using errcode = 'P0001';
  end if;

  insert into public.professional_service_gallery_images (
    professional_service_id,
    storage_path,
    sort_order
  ) values (p_service_id, p_storage_path, v_count)
  returning id into v_image_id;

  return v_image_id;
end;
$$;

revoke all on function public.save_moderated_professional_avatar(uuid, text)
  from public, anon, authenticated;
revoke all on function public.add_moderated_professional_service_gallery_image(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.save_moderated_professional_avatar(uuid, text)
  to service_role;
grant execute on function public.add_moderated_professional_service_gallery_image(uuid, uuid, text)
  to service_role;

commit;
