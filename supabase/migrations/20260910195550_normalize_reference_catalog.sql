-- Move os catálogos de negócio para o banco e remove dados duplicados de profissionais.
begin;

create table public.service_categories (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  label text not null check (char_length(label) between 2 and 80),
  description text not null check (char_length(description) between 5 and 180),
  sort_order smallint not null unique check (sort_order > 0),
  active boolean not null default true
);

create table public.service_types (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  category_id text not null references public.service_categories(id) on update cascade,
  label text not null check (char_length(label) between 2 and 100),
  sort_order smallint not null check (sort_order > 0),
  active boolean not null default true,
  unique (category_id, sort_order)
);

create table public.administrative_regions (
  name text primary key check (char_length(name) between 2 and 80),
  sort_order smallint not null unique check (sort_order > 0),
  active boolean not null default true
);

insert into public.service_categories (id, label, description, sort_order) values
('limpeza_organizacao', 'Limpeza e organização', 'Casa limpa, organizada e bem cuidada.', 1),
('cuidados_saude', 'Cuidados e saúde', 'Apoio humano e cuidado em casa.', 2),
('alimentacao', 'Alimentação', 'Refeições e experiências à sua mesa.', 3),
('reparos_construcao', 'Reparos e construção', 'Manutenção e obra para cada ambiente.', 4),
('instalacoes_tecnologia', 'Instalações e tecnologia', 'Montagem, instalação e suporte técnico.', 5),
('jardim_piscina', 'Jardim e piscina', 'Áreas externas prontas para aproveitar.', 6),
('beleza_bem_estar', 'Beleza e bem-estar', 'Autocuidado no conforto da sua casa.', 7),
('aulas', 'Aulas particulares', 'Aprendizado personalizado onde você estiver.', 8),
('pets', 'Cuidados para pets', 'Companhia, passeio e saúde animal.', 9),
('eventos', 'Festas e eventos', 'Profissionais para fazer o evento acontecer.', 10),
('transporte_automotivo', 'Transporte e automotivo', 'Mudanças, transporte e cuidado veicular.', 11);

insert into public.service_types (id, category_id, label, sort_order) values
('faxineira_diarista', 'limpeza_organizacao', 'Faxineira / Diarista', 1),
('dedetizador', 'limpeza_organizacao', 'Dedetizador', 2),
('limpador_estofados', 'limpeza_organizacao', 'Limpeza de estofados e sofás', 3),
('limpador_caixa_dagua', 'limpeza_organizacao', 'Limpador de caixa d''água', 4),
('personal_organizer', 'limpeza_organizacao', 'Personal organizer', 5),
('passadeira', 'limpeza_organizacao', 'Passadeira', 6),
('costureira', 'limpeza_organizacao', 'Costureira', 7),
('baba', 'cuidados_saude', 'Babá', 1),
('cuidador_idosos', 'cuidados_saude', 'Cuidador de idosos', 2),
('acompanhante', 'cuidados_saude', 'Acompanhante', 3),
('enfermeiro_domiciliar', 'cuidados_saude', 'Enfermeiro domiciliar', 4),
('tecnico_enfermagem', 'cuidados_saude', 'Técnico de enfermagem', 5),
('cozinheiro', 'alimentacao', 'Cozinheiro(a) em domicílio', 1),
('churrasqueiro', 'alimentacao', 'Churrasqueiro', 2),
('pizzaiolo', 'alimentacao', 'Pizzaiolo', 3),
('bartender', 'alimentacao', 'Bartender', 4),
('garcom', 'alimentacao', 'Garçom', 5),
('confeiteiro', 'alimentacao', 'Confeiteiro', 6),
('chef_domicilio', 'alimentacao', 'Chef em domicílio', 7),
('buffet_domicilio', 'alimentacao', 'Buffet em domicílio', 8),
('eletricista', 'reparos_construcao', 'Eletricista', 1),
('encanador', 'reparos_construcao', 'Encanador', 2),
('desentupidor', 'reparos_construcao', 'Desentupidor', 3),
('marido_aluguel', 'reparos_construcao', 'Marido de aluguel', 4),
('pedreiro', 'reparos_construcao', 'Pedreiro', 5),
('pintor', 'reparos_construcao', 'Pintor', 6),
('gesseiro', 'reparos_construcao', 'Gesseiro', 7),
('drywall', 'reparos_construcao', 'Drywall', 8),
('azulejista', 'reparos_construcao', 'Azulejista', 9),
('marceneiro', 'reparos_construcao', 'Marceneiro', 10),
('serralheiro', 'reparos_construcao', 'Serralheiro', 11),
('vidraceiro', 'reparos_construcao', 'Vidraceiro', 12),
('chaveiro', 'reparos_construcao', 'Chaveiro', 13),
('montador_moveis', 'instalacoes_tecnologia', 'Montagem e instalação de móveis', 1),
('instalador_cortinas_persianas', 'instalacoes_tecnologia', 'Instalador de cortinas e persianas', 2),
('instalador_tv', 'instalacoes_tecnologia', 'Instalação de TV e suporte', 3),
('tecnico_ar_condicionado', 'instalacoes_tecnologia', 'Técnico de ar-condicionado', 4),
('tecnico_eletrodomesticos', 'instalacoes_tecnologia', 'Técnico de eletrodomésticos', 5),
('tecnico_informatica', 'instalacoes_tecnologia', 'Técnico de informática', 6),
('instalador_internet_redes', 'instalacoes_tecnologia', 'Instalador de internet e redes', 7),
('instalador_cameras', 'instalacoes_tecnologia', 'Instalador de câmeras', 8),
('instalador_alarme', 'instalacoes_tecnologia', 'Instalador de alarme', 9),
('instalador_fechadura_eletronica', 'instalacoes_tecnologia', 'Instalador de fechadura eletrônica', 10),
('jardineiro', 'jardim_piscina', 'Jardineiro', 1),
('paisagista', 'jardim_piscina', 'Paisagista', 2),
('piscineiro', 'jardim_piscina', 'Limpeza e manutenção de piscinas', 3),
('manicure_pedicure', 'beleza_bem_estar', 'Manicure e pedicure', 1),
('cabeleireiro', 'beleza_bem_estar', 'Cabeleireiro', 2),
('barbeiro', 'beleza_bem_estar', 'Barbeiro', 3),
('maquiador', 'beleza_bem_estar', 'Maquiador', 4),
('designer_sobrancelhas', 'beleza_bem_estar', 'Designer de sobrancelhas', 5),
('massagista', 'beleza_bem_estar', 'Massagista', 6),
('personal_trainer', 'beleza_bem_estar', 'Personal trainer', 7),
('professor_particular', 'aulas', 'Professor particular', 1),
('professor_idiomas', 'aulas', 'Professor de idiomas', 2),
('professor_musica', 'aulas', 'Professor de música', 3),
('reforco_escolar', 'aulas', 'Reforço escolar', 4),
('pet_sitter', 'pets', 'Pet sitter', 1),
('dog_walker', 'pets', 'Dog walker', 2),
('banho_tosa_domicilio', 'pets', 'Banho e tosa em domicílio', 3),
('adestrador', 'pets', 'Adestrador', 4),
('veterinario_domicilio', 'pets', 'Veterinário em domicílio', 5),
('fotografo', 'eventos', 'Fotógrafo', 1),
('filmagem', 'eventos', 'Filmagem', 2),
('dj', 'eventos', 'DJ', 3),
('musico', 'eventos', 'Músico', 4),
('recreador_infantil', 'eventos', 'Recreador infantil', 5),
('animador_festa', 'eventos', 'Animador de festa', 6),
('decorador_festas', 'eventos', 'Decorador de festas', 7),
('cerimonialista', 'eventos', 'Cerimonialista', 8),
('seguranca_eventos', 'eventos', 'Segurança para eventos', 9),
('montador_festas', 'eventos', 'Montador de festas', 10),
('lavador_carros_domicilio', 'transporte_automotivo', 'Lavagem de veículos em domicílio', 1),
('frete', 'transporte_automotivo', 'Frete e carreto', 2),
('pequenas_mudancas', 'transporte_automotivo', 'Pequenas mudanças', 3),
('montador_desmontador_mudanca', 'transporte_automotivo', 'Montador/desmontador para mudança', 4),
('motorista_particular', 'transporte_automotivo', 'Motorista particular', 5),
('mecanico_domicilio', 'transporte_automotivo', 'Mecânico em domicílio', 6),
('eletricista_automotivo', 'transporte_automotivo', 'Eletricista automotivo', 7),
('instalador_acessorios_automotivos', 'transporte_automotivo', 'Instalador de acessórios automotivos', 8);

insert into public.administrative_regions (name, sort_order) values
('Plano Piloto', 1),
('Gama', 2),
('Taguatinga', 3),
('Brazlândia', 4),
('Sobradinho', 5),
('Planaltina', 6),
('Paranoá', 7),
('Núcleo Bandeirante', 8),
('Ceilândia', 9),
('Guará', 10),
('Cruzeiro', 11),
('Samambaia', 12),
('Santa Maria', 13),
('São Sebastião', 14),
('Recanto das Emas', 15),
('Lago Sul', 16),
('Riacho Fundo', 17),
('Lago Norte', 18),
('Candangolândia', 19),
('Águas Claras', 20),
('Riacho Fundo II', 21),
('Sudoeste/Octogonal', 22),
('Varjão', 23),
('Park Way', 24),
('SCIA/Estrutural', 25),
('Sobradinho II', 26),
('Jardim Botânico', 27),
('Itapoã', 28),
('SIA', 29),
('Vicente Pires', 30),
('Fercal', 31),
('Sol Nascente/Pôr do Sol', 32),
('Arniqueira', 33),
('Arapoanga', 34),
('Água Quente', 35);

create table public.professional_regions (
  professional_id uuid not null references public.professionals(id) on delete cascade,
  region_name text not null references public.administrative_regions(name) on update cascade,
  created_at timestamptz not null default now(),
  primary key (professional_id, region_name)
);

insert into public.professional_regions (professional_id, region_name)
select p.id, region_name
from public.professionals p
cross join lateral unnest(p.neighborhoods) as region_name;

drop index if exists public.professionals_category_active_idx;
drop index if exists public.professionals_neighborhoods_idx;
alter table public.professionals drop constraint professionals_category_check;
alter table public.professionals drop constraint professionals_service_type_check;
alter table public.professionals
  add constraint professionals_service_type_fkey
  foreign key (service_type) references public.service_types(id) on update cascade not valid;
alter table public.professionals validate constraint professionals_service_type_fkey;
alter table public.professionals drop constraint professionals_neighborhoods_check;
alter table public.professionals drop column category;
alter table public.professionals drop column neighborhoods;

alter table public.bookings
  add constraint bookings_neighborhood_fkey
  foreign key (neighborhood) references public.administrative_regions(name) on update cascade not valid;
alter table public.bookings validate constraint bookings_neighborhood_fkey;

create index service_types_category_order_idx
  on public.service_types (category_id, sort_order) where active;
create index professional_regions_region_professional_idx
  on public.professional_regions (region_name, professional_id);

alter table public.service_categories enable row level security;
alter table public.service_types enable row level security;
alter table public.administrative_regions enable row level security;
alter table public.professional_regions enable row level security;

create policy service_categories_public_read on public.service_categories for select
  to anon, authenticated using (active);
create policy service_types_public_read on public.service_types for select
  to anon, authenticated using (active);
create policy administrative_regions_public_read on public.administrative_regions for select
  to anon, authenticated using (active);
create policy professional_regions_public_read on public.professional_regions for select
  to anon, authenticated
  using (exists (
    select 1 from public.professionals p
    where p.id = professional_id and (p.active or p.user_id = (select auth.uid()))
  ));

revoke all on public.service_categories, public.service_types, public.administrative_regions, public.professional_regions from anon, authenticated;
grant select on public.service_categories, public.service_types, public.administrative_regions, public.professional_regions to anon, authenticated;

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
  if not exists (
    select 1 from public.professional_regions
    where professional_id = v_professional.id and region_name = p_neighborhood
  ) then raise exception 'AREA_NOT_SERVED' using errcode = 'P0001'; end if;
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

create or replace function public.register_professional(
  p_name text,
  p_service_type text,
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
    or not exists (select 1 from public.service_types where id = p_service_type and active)
    or char_length(trim(p_title)) not between 5 and 100
    or char_length(trim(p_bio)) not between 20 and 1200
    or p_price not between 1000 and 500000
    or p_duration not between 30 and 480 or p_duration % 30 <> 0
    or coalesce(cardinality(p_neighborhoods), 0) < 1
    or cardinality(p_neighborhoods) <> (select count(distinct region_name) from unnest(p_neighborhoods) region_name)
    or exists (
      select 1
      from unnest(p_neighborhoods) region_name
      left join public.administrative_regions r on r.name = region_name and r.active
      where r.name is null
    )
  then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;

  insert into public.professionals (
    user_id, display_name, service_type, service_title, bio, price_cents, duration_minutes
  ) values (
    v_user_id, trim(p_name), p_service_type, trim(p_title), trim(p_bio), p_price, p_duration
  )
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    service_type = excluded.service_type,
    service_title = excluded.service_title,
    bio = excluded.bio,
    price_cents = excluded.price_cents,
    duration_minutes = excluded.duration_minutes,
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

commit;
