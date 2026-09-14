begin;

alter table public.professional_subscriptions
  add column stripe_customer_id text unique,
  add column stripe_subscription_id text unique,
  add column stripe_status text;

create index professional_subscriptions_stripe_customer_idx
  on public.professional_subscriptions (stripe_customer_id)
  where stripe_customer_id is not null;

create index professional_subscriptions_stripe_subscription_idx
  on public.professional_subscriptions (stripe_subscription_id)
  where stripe_subscription_id is not null;

commit;
