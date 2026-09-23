begin;

-- A leitura continua protegida pela policy professional_subscriptions_owner_read.
-- Escritas da assinatura são feitas pelos fluxos de backend e webhooks.
revoke all on table public.professional_subscriptions from anon, authenticated;
grant select on table public.professional_subscriptions to authenticated;

-- Esta função é usada pelo event trigger para habilitar RLS em novas tabelas.
-- Ela não precisa ser executável por clientes nem pelo service role.
do $migration$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated, service_role';
  end if;
end;
$migration$;

commit;
