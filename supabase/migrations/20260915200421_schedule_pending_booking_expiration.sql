-- Requer a extensão pg_cron ativada em Supabase → Integrations → Cron.
select cron.schedule(
  'expire-pending-bookings',
  '*/15 * * * *',
  'select public.expire_pending_bookings();'
);
