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
  const subscriptions =
    data.professional_subscriptions as unknown as ViewerSubscription["subscription"][];
  return {
    id: data.id,
    userId: data.user_id,
    displayName: data.display_name,
    subscription: subscriptions[0] || null,
  } satisfies ViewerSubscription;
}

function stripeId(value: string | { id: string } | null) {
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

export async function saveCheckoutReference(
  professionalId: string,
  customer: string | { id: string } | null,
  subscription: string | { id: string } | null,
) {
  const admin = createAdminClient();
  if (!admin) throw new Error("BILLING_CONFIGURATION_REQUIRED");
  const { error } = await admin
    .from("professional_subscriptions")
    .update({
      stripe_customer_id: stripeId(customer),
      stripe_subscription_id: stripeId(subscription),
      updated_at: new Date().toISOString(),
    })
    .eq("professional_id", professionalId);
  if (error) throw new Error("BILLING_STORAGE_FAILED");
}

export async function syncStripeSubscription(
  subscription: Stripe.Subscription,
) {
  const admin = createAdminClient();
  if (!admin) throw new Error("BILLING_CONFIGURATION_REQUIRED");
  const metadataProfessionalId = subscription.metadata.professional_id;
  let professionalId = metadataProfessionalId || null;
  if (!professionalId) {
    const { data, error } = await admin
      .from("professional_subscriptions")
      .select("professional_id")
      .eq("stripe_customer_id", stripeId(subscription.customer))
      .maybeSingle();
    if (error) throw new Error("BILLING_STORAGE_FAILED");
    professionalId = data?.professional_id || null;
  }
  if (!professionalId) throw new Error("BILLING_PROFESSIONAL_NOT_FOUND");

  const periodEnd = subscription.items.data[0]?.current_period_end;
  const isActive = ["active", "trialing"].includes(subscription.status);
  const { error } = await admin
    .from("professional_subscriptions")
    .update({
      status: isActive ? "active" : "cancelled",
      current_period_ends_at:
        isActive && periodEnd
          ? new Date(periodEnd * 1_000).toISOString()
          : null,
      stripe_customer_id: stripeId(subscription.customer),
      stripe_subscription_id: subscription.id,
      stripe_status: subscription.status,
      updated_at: new Date().toISOString(),
    })
    .eq("professional_id", professionalId);
  if (error) throw new Error("BILLING_STORAGE_FAILED");
}
