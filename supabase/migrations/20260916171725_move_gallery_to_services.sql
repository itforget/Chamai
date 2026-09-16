begin;

-- Ainda não há fotos cadastradas: a galeria anterior pode ser substituída sem
-- copiar dados. Cada imagem passa a pertencer a uma oferta específica.
drop function if exists public.add_professional_gallery_image(text);
drop function if exists public.delete_professional_gallery_image(uuid);
drop table if exists public.professional_gallery_images;

create table public.professional_service_gallery_images (
  id uuid primary key default gen_random_uuid(),
  professional_service_id uuid not null
    references public.professional_services(id) on delete cascade,
  storage_path text not null unique,
  sort_order smallint not null default 0 check (sort_order between 0 and 5),
  created_at timestamptz not null default now()
);

create index professional_service_gallery_images_service_sort_idx
  on public.professional_service_gallery_images (
    professional_service_id,
    sort_order,
    created_at
  );

alter table public.professional_service_gallery_images enable row level security;

create policy professional_service_gallery_images_public_or_owner_read
  on public.professional_service_gallery_images
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.professional_services service
      join public.professionals professional
        on professional.id = service.professional_id
      where service.id = professional_service_gallery_images.professional_service_id
        and (
          (service.status = 'active' and professional.active)
          or professional.user_id = (select auth.uid())
        )
    )
  );

revoke all on table public.professional_service_gallery_images from anon, authenticated;
grant select on table public.professional_service_gallery_images to anon, authenticated;

create function public.add_professional_service_gallery_image(
  p_service_id uuid,
  p_storage_path text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_image_id uuid;
  v_count integer;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;

  perform 1
  from public.professional_services service
  join public.professionals professional
    on professional.id = service.professional_id
  where service.id = p_service_id
    and professional.user_id = v_user_id
  for update of service;
  if not found then raise exception 'SERVICE_NOT_FOUND' using errcode = 'P0001'; end if;

  if p_storage_path !~ ('^' || v_user_id::text || '/gallery/[a-z0-9-]+\.(jpg|jpeg|png|webp)$')
    or not exists (
      select 1
      from storage.objects
      where bucket_id = 'professional-media'
        and name = p_storage_path
        and owner_id = v_user_id::text
    )
  then raise exception 'INVALID_MEDIA_PATH' using errcode = 'P0001'; end if;

  select count(*) into v_count
  from public.professional_service_gallery_images
  where professional_service_id = p_service_id;
  if v_count >= 6 then raise exception 'GALLERY_LIMIT_REACHED' using errcode = 'P0001'; end if;

  insert into public.professional_service_gallery_images (
    professional_service_id,
    storage_path,
    sort_order
  ) values (p_service_id, p_storage_path, v_count)
  returning id into v_image_id;
  return v_image_id;
end;
$$;

create function public.delete_professional_service_gallery_image(p_image_id uuid)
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

  delete from public.professional_service_gallery_images image
  using public.professional_services service, public.professionals professional
  where image.id = p_image_id
    and service.id = image.professional_service_id
    and professional.id = service.professional_id
    and professional.user_id = v_user_id
  returning image.storage_path into v_storage_path;
  if not found then raise exception 'GALLERY_IMAGE_NOT_FOUND' using errcode = 'P0001'; end if;
  return v_storage_path;
end;
$$;

revoke all on function public.add_professional_service_gallery_image(uuid, text) from public, anon;
revoke all on function public.delete_professional_service_gallery_image(uuid) from public, anon;
grant execute on function public.add_professional_service_gallery_image(uuid, text) to authenticated;
grant execute on function public.delete_professional_service_gallery_image(uuid) to authenticated;

commit;
