-- Consolida sete opções redundantes e preserva compatibilidade com IDs antigos.
begin;

update public.professionals
set service_type = case service_type
  when 'cozinheira_domestica' then 'cozinheiro'
  when 'limpador_sofa' then 'limpador_estofados'
  when 'instalador_moveis' then 'montador_moveis'
  when 'instalador_suporte_tv' then 'instalador_tv'
  when 'limpador_piscina' then 'piscineiro'
  when 'lavador_veiculos' then 'lavador_carros_domicilio'
  when 'carreto' then 'frete'
  else service_type
end
where service_type in (
  'cozinheira_domestica', 'limpador_sofa', 'instalador_moveis',
  'instalador_suporte_tv', 'limpador_piscina', 'lavador_veiculos', 'carreto'
);

alter table public.professionals drop constraint professionals_service_type_check;
alter table public.professionals add constraint professionals_service_type_check check (service_type in (
  'faxineira_diarista', 'dedetizador', 'limpador_estofados', 'limpador_caixa_dagua',
  'personal_organizer', 'passadeira', 'costureira', 'baba', 'cuidador_idosos',
  'acompanhante', 'enfermeiro_domiciliar', 'tecnico_enfermagem', 'cozinheiro',
  'churrasqueiro', 'pizzaiolo', 'bartender', 'garcom', 'confeiteiro', 'chef_domicilio',
  'buffet_domicilio', 'eletricista', 'encanador', 'desentupidor', 'marido_aluguel',
  'pedreiro', 'pintor', 'gesseiro', 'drywall', 'azulejista', 'marceneiro', 'serralheiro',
  'vidraceiro', 'chaveiro', 'montador_moveis', 'instalador_cortinas_persianas',
  'instalador_tv', 'tecnico_ar_condicionado', 'tecnico_eletrodomesticos',
  'tecnico_informatica', 'instalador_internet_redes', 'instalador_cameras',
  'instalador_alarme', 'instalador_fechadura_eletronica', 'jardineiro', 'paisagista',
  'piscineiro', 'manicure_pedicure', 'cabeleireiro', 'barbeiro', 'maquiador',
  'designer_sobrancelhas', 'massagista', 'personal_trainer', 'professor_particular',
  'professor_idiomas', 'professor_musica', 'reforco_escolar', 'pet_sitter', 'dog_walker',
  'banho_tosa_domicilio', 'adestrador', 'veterinario_domicilio', 'fotografo', 'filmagem',
  'dj', 'musico', 'recreador_infantil', 'animador_festa', 'decorador_festas',
  'cerimonialista', 'seguranca_eventos', 'montador_festas', 'lavador_carros_domicilio',
  'frete', 'pequenas_mudancas', 'montador_desmontador_mudanca', 'motorista_particular',
  'mecanico_domicilio', 'eletricista_automotivo', 'instalador_acessorios_automotivos'
));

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
  v_category text;
  v_service_type text;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED' using errcode = 'P0001'; end if;

  v_service_type := case p_service_type
    when 'cozinheira_domestica' then 'cozinheiro'
    when 'limpador_sofa' then 'limpador_estofados'
    when 'instalador_moveis' then 'montador_moveis'
    when 'instalador_suporte_tv' then 'instalador_tv'
    when 'limpador_piscina' then 'piscineiro'
    when 'lavador_veiculos' then 'lavador_carros_domicilio'
    when 'carreto' then 'frete'
    else p_service_type
  end;

  v_category := case
    when v_service_type = any(array['faxineira_diarista','dedetizador','limpador_estofados','limpador_caixa_dagua','personal_organizer','passadeira','costureira']) then 'limpeza_organizacao'
    when v_service_type = any(array['baba','cuidador_idosos','acompanhante','enfermeiro_domiciliar','tecnico_enfermagem']) then 'cuidados_saude'
    when v_service_type = any(array['cozinheiro','churrasqueiro','pizzaiolo','bartender','garcom','confeiteiro','chef_domicilio','buffet_domicilio']) then 'alimentacao'
    when v_service_type = any(array['eletricista','encanador','desentupidor','marido_aluguel','pedreiro','pintor','gesseiro','drywall','azulejista','marceneiro','serralheiro','vidraceiro','chaveiro']) then 'reparos_construcao'
    when v_service_type = any(array['montador_moveis','instalador_cortinas_persianas','instalador_tv','tecnico_ar_condicionado','tecnico_eletrodomesticos','tecnico_informatica','instalador_internet_redes','instalador_cameras','instalador_alarme','instalador_fechadura_eletronica']) then 'instalacoes_tecnologia'
    when v_service_type = any(array['jardineiro','paisagista','piscineiro']) then 'jardim_piscina'
    when v_service_type = any(array['manicure_pedicure','cabeleireiro','barbeiro','maquiador','designer_sobrancelhas','massagista','personal_trainer']) then 'beleza_bem_estar'
    when v_service_type = any(array['professor_particular','professor_idiomas','professor_musica','reforco_escolar']) then 'aulas'
    when v_service_type = any(array['pet_sitter','dog_walker','banho_tosa_domicilio','adestrador','veterinario_domicilio']) then 'pets'
    when v_service_type = any(array['fotografo','filmagem','dj','musico','recreador_infantil','animador_festa','decorador_festas','cerimonialista','seguranca_eventos','montador_festas']) then 'eventos'
    when v_service_type = any(array['lavador_carros_domicilio','frete','pequenas_mudancas','montador_desmontador_mudanca','motorista_particular','mecanico_domicilio','eletricista_automotivo','instalador_acessorios_automotivos']) then 'transporte_automotivo'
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
    v_user_id, trim(p_name), v_category, v_service_type, trim(p_title), trim(p_bio),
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

commit;
