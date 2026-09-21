begin;

-- A remoção do usuário pelo Supabase Auth apaga seus agendamentos e os dados
-- vinculados a eles. Sem essas ações, os FKs impedem a exclusão da conta.
alter table public.bookings
  drop constraint bookings_customer_id_fkey,
  add constraint bookings_customer_id_fkey
    foreign key (customer_id) references auth.users(id) on delete cascade,
  drop constraint bookings_professional_id_fkey,
  add constraint bookings_professional_id_fkey
    foreign key (professional_id) references public.professionals(id) on delete cascade,
  drop constraint bookings_cancelled_by_fkey,
  add constraint bookings_cancelled_by_fkey
    foreign key (cancelled_by) references auth.users(id) on delete set null;

create index bookings_cancelled_by_idx
  on public.bookings (cancelled_by) where cancelled_by is not null;

-- O servidor verifica este marcador antes de cancelar a assinatura ou apagar
-- arquivos, evitando uma exclusão parcial se o código for publicado primeiro.
create function public.account_deletion_ready()
returns boolean language sql stable set search_path = '' as $$
  select true;
$$;
revoke all on function public.account_deletion_ready() from public, anon, authenticated;
grant execute on function public.account_deletion_ready() to service_role;

commit;
