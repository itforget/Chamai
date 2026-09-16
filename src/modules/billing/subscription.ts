import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";

type ViewerSubscription = {
  id: string;
  userId: string;
  displayName: string;
  subscription: {
    professional_id: string;
    status: "trial" | "active" | "cancelled";
    trial_ends_at: string;
    current_period_ends_at: string | null;
    stripe_customer_id: string | null;
    stripe_subscription_id: string | null;
  } | null;
};

export function isSubscriptionCurrent(
  subscription: ViewerSubscription["subscription"],
  now = Date.now(),
) {
  if (!subscription || subscription.status === "cancelled") return false;
  const endsAt =
    subscription.status === "trial"
      ? subscription.trial_ends_at
      : subscription.current_period_ends_at;
  return Boolean(endsAt && Date.parse(endsAt) > now);
}

export async function loadViewerSubscription(userId: string) {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin
    .from("professionals")
    .select(
      "id,user_id,display_name,professional_subscriptions(professional_id,status,trial_ends_at,current_period_ends_at,stripe_customer_id,stripe_subscription_id)",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  // Relações 1:1 retornam um objeto (ou null), não uma lista.
  const subscription =
    data.professional_subscriptions as unknown as ViewerSubscription["subscription"];
  return {
    id: data.id,
    userId: data.user_id,
    displayName: data.display_name,
    subscription: subscription || null,
  } satisfies ViewerSubscription;
}

function stripeId(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : value?.id || null;
}

export async function saveStripeCustomer(
  professionalId: string,
  stripeCustomerId: string,
) {
  const admin = createAdminClient();
  if (!admin) throw new Error("BILLING_CONFIGURATION_REQUIRED");
  const { error } = await admin
    .from("professional_subscriptions")
    .update({
      stripe_customer_id: stripeCustomerId,
      updated_at: new Date().toISOString(),
    })
    .eq("professional_id", professionalId);
  if (error) throw new Error("BILLING_STORAGE_FAILED");
}

export async function recordStripeCheckoutEvent(
  event: Stripe.Event,
  professionalId: string,
  customer: string | { id: string } | null,
  subscription: string | { id: string } | null,
) {
  const admin = createAdminClient();
  if (!admin) throw new Error("BILLING_CONFIGURATION_REQUIRED");
  const customerId = stripeId(customer);
  const subscriptionId = stripeId(subscription);
  if (!customerId || !subscriptionId)
    throw new Error("STRIPE_CHECKOUT_REFERENCE_REQUIRED");
  const { error } = await admin.rpc("record_stripe_checkout_event", {
    p_event_id: event.id,
    p_event_type: event.type,
    p_event_created_at: new Date(event.created * 1_000).toISOString(),
    p_professional_id: professionalId,
    p_customer_id: customerId,
    p_subscription_id: subscriptionId,
  });
  if (error) throw new Error("BILLING_STORAGE_FAILED");
}

export async function syncStripeSubscription(
  event: Stripe.Event,
  subscription: Stripe.Subscription,
) {
  const admin = createAdminClient();
  if (!admin) throw new Error("BILLING_CONFIGURATION_REQUIRED");
  const customerId = stripeId(subscription.customer);
  if (!customerId) throw new Error("STRIPE_SUBSCRIPTION_REFERENCE_REQUIRED");
  const periodEnd = subscription.items.data[0]?.current_period_end;
  const { error } = await admin.rpc("sync_stripe_subscription_event", {
    p_event_id: event.id,
    p_event_type: event.type,
    p_event_created_at: new Date(event.created * 1_000).toISOString(),
    p_subscription_id: subscription.id,
    p_customer_id: customerId,
    p_stripe_status: subscription.status,
    p_current_period_ends_at: periodEnd
      ? new Date(periodEnd * 1_000).toISOString()
      : null,
    p_metadata_professional_id: subscription.metadata.professional_id || null,
  });
  if (error) throw new Error("BILLING_STORAGE_FAILED");
}
