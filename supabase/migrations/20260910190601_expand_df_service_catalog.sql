-- Amplia a operação para as 35 Regiões Administrativas do DF e 87 tipos de serviço.
alter table public.professionals add column service_type text;

update public.professionals
set service_type = case
  when category = 'limpeza' then 'faxineira_diarista'
  when category = 'eletrica' then 'eletricista'
  when category = 'hidraulica' then 'encanador'
  when category = 'montagem' then 'montador_moveis'
  when category = 'jardinagem' then 'jardineiro'
  when category = 'pets' and lower(service_title) like '%passeio%' then 'dog_walker'
  when category = 'pets' then 'pet_sitter'
end;

alter table public.professionals drop constraint professionals_category_check;
alter table public.professionals drop constraint professionals_neighborhoods_check;

update public.professionals
set
  category = case
    when category = 'limpeza' then 'limpeza_organizacao'
    when category in ('eletrica', 'hidraulica') then 'reparos_construcao'
    when category = 'montagem' then 'instalacoes_tecnologia'
    when category = 'jardinagem' then 'jardim_piscina'
    else category
  end,
  neighborhoods = (
    select array_agg(distinct case
      when region in ('Asa Norte', 'Asa Sul') then 'Plano Piloto'
      when region = 'Sudoeste' then 'Sudoeste/Octogonal'
      else region
    end)
    from unnest(neighborhoods) as region
  );

alter table public.professionals alter column service_type set not null;
alter table public.professionals add constraint professionals_category_check check (category in (
  'limpeza_organizacao', 'cuidados_saude', 'alimentacao', 'reparos_construcao',
  'instalacoes_tecnologia', 'jardim_piscina', 'beleza_bem_estar', 'aulas', 'pets',
  'eventos', 'transporte_automotivo'
));
alter table public.professionals add constraint professionals_service_type_check check (service_type in (
  'faxineira_diarista', 'dedetizador', 'limpador_estofados', 'limpador_sofa',
  'limpador_caixa_dagua', 'personal_organizer', 'passadeira', 'costureira', 'baba',
  'cuidador_idosos', 'acompanhante', 'enfermeiro_domiciliar', 'tecnico_enfermagem',
  'cozinheiro', 'cozinheira_domestica', 'churrasqueiro', 'pizzaiolo', 'bartender',
  'garcom', 'confeiteiro', 'chef_domicilio', 'buffet_domicilio', 'eletricista',
  'encanador', 'desentupidor', 'marido_aluguel', 'pedreiro', 'pintor', 'gesseiro',
  'drywall', 'azulejista', 'marceneiro', 'serralheiro', 'vidraceiro', 'chaveiro',
  'montador_moveis', 'instalador_moveis', 'instalador_cortinas_persianas',
  'instalador_tv', 'instalador_suporte_tv', 'tecnico_ar_condicionado',
  'tecnico_eletrodomesticos', 'tecnico_informatica', 'instalador_internet_redes',
  'instalador_cameras', 'instalador_alarme', 'instalador_fechadura_eletronica',
  'jardineiro', 'paisagista', 'piscineiro', 'limpador_piscina', 'manicure_pedicure',
  'cabeleireiro', 'barbeiro', 'maquiador', 'designer_sobrancelhas', 'massagista',
  'personal_trainer', 'professor_particular', 'professor_idiomas', 'professor_musica',
  'reforco_escolar', 'pet_sitter', 'dog_walker', 'banho_tosa_domicilio', 'adestrador',
  'veterinario_domicilio', 'fotografo', 'filmagem', 'dj', 'musico',
  'recreador_infantil', 'animador_festa', 'decorador_festas', 'cerimonialista',
  'seguranca_eventos', 'montador_festas', 'lavador_carros_domicilio', 'frete', 'carreto',
  'pequenas_mudancas', 'montador_desmontador_mudanca', 'motorista_particular',
  'lavador_veiculos', 'mecanico_domicilio', 'eletricista_automotivo',
  'instalador_acessorios_automotivos'
));
alter table public.professionals add constraint professionals_neighborhoods_check check (
  cardinality(neighborhoods) between 1 and 35
  and neighborhoods <@ array[
    'Plano Piloto', 'Gama', 'Taguatinga', 'Brazlândia', 'Sobradinho', 'Planaltina',
    'Paranoá', 'Núcleo Bandeirante', 'Ceilândia', 'Guará', 'Cruzeiro', 'Samambaia',
    'Santa Maria', 'São Sebastião', 'Recanto das Emas', 'Lago Sul', 'Riacho Fundo',
    'Lago Norte', 'Candangolândia', 'Águas Claras', 'Riacho Fundo II',
    'Sudoeste/Octogonal', 'Varjão', 'Park Way', 'SCIA/Estrutural', 'Sobradinho II',
    'Jardim Botânico', 'Itapoã', 'SIA', 'Vicente Pires', 'Fercal',
    'Sol Nascente/Pôr do Sol', 'Arniqueira', 'Arapoanga', 'Água Quente'
  ]::text[]
);

create index professionals_service_type_active_idx on public.professionals (service_type) where active;

drop function public.register_professional(text, text, text, text, integer, integer, text[]);

create function public.register_professional(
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
  v_category text;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;

  v_category := case
    when p_service_type = any(array['faxineira_diarista','dedetizador','limpador_estofados','limpador_sofa','limpador_caixa_dagua','personal_organizer','passadeira','costureira']) then 'limpeza_organizacao'
    when p_service_type = any(array['baba','cuidador_idosos','acompanhante','enfermeiro_domiciliar','tecnico_enfermagem']) then 'cuidados_saude'
    when p_service_type = any(array['cozinheiro','cozinheira_domestica','churrasqueiro','pizzaiolo','bartender','garcom','confeiteiro','chef_domicilio','buffet_domicilio']) then 'alimentacao'
    when p_service_type = any(array['eletricista','encanador','desentupidor','marido_aluguel','pedreiro','pintor','gesseiro','drywall','azulejista','marceneiro','serralheiro','vidraceiro','chaveiro']) then 'reparos_construcao'
    when p_service_type = any(array['montador_moveis','instalador_moveis','instalador_cortinas_persianas','instalador_tv','instalador_suporte_tv','tecnico_ar_condicionado','tecnico_eletrodomesticos','tecnico_informatica','instalador_internet_redes','instalador_cameras','instalador_alarme','instalador_fechadura_eletronica']) then 'instalacoes_tecnologia'
    when p_service_type = any(array['jardineiro','paisagista','piscineiro','limpador_piscina']) then 'jardim_piscina'
    when p_service_type = any(array['manicure_pedicure','cabeleireiro','barbeiro','maquiador','designer_sobrancelhas','massagista','personal_trainer']) then 'beleza_bem_estar'
    when p_service_type = any(array['professor_particular','professor_idiomas','professor_musica','reforco_escolar']) then 'aulas'
    when p_service_type = any(array['pet_sitter','dog_walker','banho_tosa_domicilio','adestrador','veterinario_domicilio']) then 'pets'
    when p_service_type = any(array['fotografo','filmagem','dj','musico','recreador_infantil','animador_festa','decorador_festas','cerimonialista','seguranca_eventos','montador_festas']) then 'eventos'
    when p_service_type = any(array['lavador_carros_domicilio','frete','carreto','pequenas_mudancas','montador_desmontador_mudanca','motorista_particular','lavador_veiculos','mecanico_domicilio','eletricista_automotivo','instalador_acessorios_automotivos']) then 'transporte_automotivo'
  end;

  if char_length(trim(p_name)) not between 3 and 80
    or v_category is null
    or char_length(trim(p_title)) not between 5 and 100
    or char_length(trim(p_bio)) not between 20 and 1200
    or p_price not between 1000 and 500000
    or p_duration not between 30 and 480 or p_duration % 30 <> 0
    or coalesce(cardinality(p_neighborhoods), 0) not between 1 and 35
    or not (p_neighborhoods <@ array[
      'Plano Piloto', 'Gama', 'Taguatinga', 'Brazlândia', 'Sobradinho', 'Planaltina',
      'Paranoá', 'Núcleo Bandeirante', 'Ceilândia', 'Guará', 'Cruzeiro', 'Samambaia',
      'Santa Maria', 'São Sebastião', 'Recanto das Emas', 'Lago Sul', 'Riacho Fundo',
      'Lago Norte', 'Candangolândia', 'Águas Claras', 'Riacho Fundo II',
      'Sudoeste/Octogonal', 'Varjão', 'Park Way', 'SCIA/Estrutural', 'Sobradinho II',
      'Jardim Botânico', 'Itapoã', 'SIA', 'Vicente Pires', 'Fercal',
      'Sol Nascente/Pôr do Sol', 'Arniqueira', 'Arapoanga', 'Água Quente'
    ]::text[])
  then raise exception 'INVALID_PROFESSIONAL_DATA' using errcode = 'P0001'; end if;

  insert into public.professionals (
    user_id, display_name, category, service_type, service_title, bio,
    neighborhoods, price_cents, duration_minutes
  ) values (
    v_user_id, trim(p_name), v_category, p_service_type, trim(p_title), trim(p_bio),
    p_neighborhoods, p_price, p_duration
  )
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    category = excluded.category,
    service_type = excluded.service_type,
    service_title = excluded.service_title,
    bio = excluded.bio,
    neighborhoods = excluded.neighborhoods,
    price_cents = excluded.price_cents,
    duration_minutes = excluded.duration_minutes,
    active = true,
    updated_at = now()
  returning id into v_professional_id;

  if not exists (select 1 from public.weekly_schedules where professional_id = v_professional_id) then
    insert into public.weekly_schedules (professional_id, weekday, start_minute, end_minute)
    select v_professional_id, day, 480, 1080 from generate_series(1, 6) day;
  end if;
  return v_professional_id;
end;
$$;

revoke all on function public.register_professional(text, text, text, text, integer, integer, text[]) from public, anon;
grant execute on function public.register_professional(text, text, text, text, integer, integer, text[]) to authenticated;
