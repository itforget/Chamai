-- CPF somente no Vault; a coluna pública permanece nula para compatibilidade.
begin;

create extension if not exists supabase_vault with schema vault;
create extension if not exists pgcrypto with schema extensions;

-- Nenhum cliente público deve consultar segredos ou a visão de descriptografia.
revoke all on vault.secrets, vault.decrypted_secrets from public, anon, authenticated;
do $$
declare v_function regprocedure;
begin
  for v_function in
    select procedure.oid::regprocedure from pg_proc procedure
    join pg_namespace namespace on namespace.oid = procedure.pronamespace
    where namespace.nspname = 'vault'
      and procedure.proname in ('create_secret', 'update_secret')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', v_function);
  end loop;
end;
$$;

do $$
begin
  if not exists (
    select 1 from vault.secrets where name = 'chamai_cpf_index_key_v1'
  ) then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'chamai_cpf_index_key_v1',
      'Chave privada para unicidade dos CPFs; não substituir sem reindexação.'
    );
  end if;
  if not exists (
    select 1 from vault.secrets where name = 'chamai_cpf_signup_key_v1'
  ) then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'chamai_cpf_signup_key_v1',
      'Chave privada de transporte de CPF no cadastro; não expor aos clientes.'
    );
  end if;
end;
$$;

create table private.user_cpfs (
  user_id uuid primary key references auth.users(id) on delete cascade
    deferrable initially deferred,
  vault_secret_id uuid not null unique references vault.secrets(id),
  cpf_hash bytea not null unique check (octet_length(cpf_hash) = 32)
);
alter table private.user_cpfs enable row level security;
revoke all on private.user_cpfs from public, anon, authenticated, service_role;

create function private.store_user_cpf(p_user_id uuid, p_cpf text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '[^0-9]', '', 'g');
  v_key text;
  v_hash bytea;
  v_existing private.user_cpfs%rowtype;
  v_secret_id uuid;
begin
  if p_user_id is null or not public.is_valid_cpf(v_cpf) then
    raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001';
  end if;
  select decrypted_secret into v_key
  from vault.decrypted_secrets where name = 'chamai_cpf_index_key_v1';
  if v_key is null then
    raise exception 'CPF_PROTECTION_UNAVAILABLE' using errcode = 'P0001';
  end if;
  v_hash := extensions.hmac('cpf:v1:' || v_cpf, v_key, 'sha256');

  select * into v_existing from private.user_cpfs
  where user_id = p_user_id for update;
  if found then
    if v_existing.cpf_hash = v_hash then return; end if;
    update private.user_cpfs set cpf_hash = v_hash where user_id = p_user_id;
    perform vault.update_secret(v_existing.vault_secret_id, v_cpf);
  else
    v_secret_id := vault.create_secret(
      v_cpf, 'chamai_cpf_' || p_user_id::text, 'CPF privado de profissional'
    );
    insert into private.user_cpfs(user_id, vault_secret_id, cpf_hash)
    values (p_user_id, v_secret_id, v_hash);
  end if;
exception when unique_violation then
  raise exception 'CPF_ALREADY_REGISTERED' using errcode = 'P0001';
end;
$$;

create function private.read_user_cpf(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select secret.decrypted_secret
  from private.user_cpfs cpf
  join vault.decrypted_secrets secret on secret.id = cpf.vault_secret_id
  where cpf.user_id = p_user_id;
$$;

create function private.protect_profile_cpf()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cpf is not null then
    perform private.store_user_cpf(new.id, new.cpf);
  end if;
  new.cpf := null;
  return new;
end;
$$;
create trigger user_profiles_protect_cpf
  before insert or update of cpf on public.user_profiles
  for each row execute function private.protect_profile_cpf();

-- BEFORE INSERT elimina o CPF do registro que o Auth usa para sessão/JWT.
-- A FK adiada permite armazenar o segredo na mesma transação do novo usuário.
create function private.protect_auth_cpf_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_payload jsonb;
begin
  if new.raw_user_meta_data ?| array['cpf', 'cpf_encrypted', 'cpf_hash'] then
    raise exception 'CPF_METADATA_NOT_ALLOWED' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT'
    and coalesce(new.raw_user_meta_data ->> 'professional_signup', '') = 'true'
    and new.raw_user_meta_data ? 'protected_cpf'
  then
    select decrypted_secret into v_key from vault.decrypted_secrets
    where name = 'chamai_cpf_signup_key_v1';
    begin
      v_payload := extensions.pgp_sym_decrypt(
        decode(new.raw_user_meta_data ->> 'protected_cpf', 'base64'), v_key
      )::jsonb;
      if v_payload ->> 'email' is distinct from lower(trim(new.email))
        or (v_payload ->> 'expires_at')::timestamptz <= clock_timestamp()
        or v_payload ->> 'expires_at' is null
      then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;
    exception when others then
      raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001';
    end;
    perform private.store_user_cpf(new.id, v_payload ->> 'cpf');
  end if;
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb)
    - 'protected_cpf';
  return new;
end;
$$;
create trigger auth_users_protect_cpf_metadata
  before insert or update of raw_user_meta_data on auth.users
  for each row execute function private.protect_auth_cpf_metadata();

-- Só o servidor pode preparar o payload. O Auth nunca recebe CPF legível.
create function public.protect_signup_cpf(p_cpf text, p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '[^0-9]', '', 'g');
  v_key text;
begin
  if not public.is_valid_cpf(v_cpf) or nullif(trim(p_email), '') is null then
    raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001';
  end if;
  select decrypted_secret into v_key from vault.decrypted_secrets
  where name = 'chamai_cpf_signup_key_v1';
  if v_key is null then
    raise exception 'CPF_PROTECTION_UNAVAILABLE' using errcode = 'P0001';
  end if;
  return encode(extensions.pgp_sym_encrypt(jsonb_build_object(
    'cpf', v_cpf,
    'email', lower(trim(p_email)),
    'expires_at', clock_timestamp() + interval '5 minutes'
  )::text, v_key, 'cipher-algo=aes256'), 'base64');
end;
$$;
revoke all on function public.protect_signup_cpf(text, text) from public, anon, authenticated;
grant execute on function public.protect_signup_cpf(text, text) to service_role;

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
  v_cpf text := private.read_user_cpf(new.id);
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
    or not coalesce(public.is_valid_cpf(v_cpf), false)
    or v_birth_date is null
    or v_birth_date > current_date - interval '18 years'
    or v_birth_date < current_date - interval '100 years'
    or v_phone !~ '^[0-9]{10,11}$'
    or char_length(v_display_name) not between 3 and 80
  then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;

  insert into public.user_profiles (id, first_name, last_name, birth_date, phone)
  values (new.id, v_first_name, v_last_name, v_birth_date, v_phone);
  insert into public.professionals (user_id, display_name)
  values (new.id, v_display_name) returning id into v_professional_id;
  insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
  select v_professional_id, day, 480, 1080 from generate_series(1, 6) day;
  return new;
exception when unique_violation then
  raise exception 'CPF_ALREADY_REGISTERED' using errcode = 'P0001';
end;
$$;

create function public.get_my_cpf()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = 'P0001';
  end if;
  return private.read_user_cpf(v_user_id);
end;
$$;

create function private.delete_user_cpf_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets where id = old.vault_secret_id;
  return old;
end;
$$;
create trigger user_cpfs_delete_secret
  after delete on private.user_cpfs
  for each row execute function private.delete_user_cpf_secret();

revoke all on function private.store_user_cpf(uuid, text) from public, anon, authenticated, service_role;
revoke all on function private.read_user_cpf(uuid) from public, anon, authenticated, service_role;
revoke all on function private.protect_profile_cpf() from public, anon, authenticated, service_role;
revoke all on function private.protect_auth_cpf_metadata() from public, anon, authenticated, service_role;
revoke all on function private.delete_user_cpf_secret() from public, anon, authenticated, service_role;
revoke all on function public.get_my_cpf() from public, anon;
grant execute on function public.get_my_cpf() to authenticated;

-- Migra todos os valores antes de eliminar as cópias legíveis.
do $$
declare v_profile record;
begin
  for v_profile in select id, cpf from public.user_profiles where cpf is not null loop
    perform private.store_user_cpf(v_profile.id, v_profile.cpf);
  end loop;
end;
$$;
update public.user_profiles set cpf = null where cpf is not null;
update auth.users
set raw_user_meta_data = raw_user_meta_data - 'cpf' - 'cpf_encrypted' - 'cpf_hash'
where raw_user_meta_data ?| array['cpf', 'cpf_encrypted', 'cpf_hash'];

-- Impede persistência legível mesmo se o trigger for alterado futuramente.
alter table public.user_profiles drop constraint user_profiles_cpf_check;
alter table public.user_profiles add constraint user_profiles_cpf_check check (cpf is null);

commit;
