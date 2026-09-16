import type Stripe from "stripe";
import { createStripeClient, stripeWebhookSecret } from "@/lib/stripe";
import {
  recordStripeCheckoutEvent,
  syncStripeSubscription,
} from "@/modules/billing/subscription";

export const runtime = "nodejs";

function stripeId(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : value?.id || null;
}

async function syncInvoiceSubscription(
  stripe: NonNullable<ReturnType<typeof createStripeClient>>,
  event: Stripe.Event,
  invoice: Stripe.Invoice,
) {
  const parent = invoice.parent;
  const subscriptionId =
    parent?.type === "subscription_details"
      ? stripeId(parent.subscription_details?.subscription)
      : null;
  if (!subscriptionId) return;

  await syncStripeSubscription(
    event,
    await stripe.subscriptions.retrieve(subscriptionId),
  );
}

export async function POST(request: Request) {
  const stripe = createStripeClient();
  const secret = stripeWebhookSecret();
  const signature = request.headers.get("stripe-signature");
  if (!stripe || !secret || !signature)
    return Response.json(
      { error: "Webhook não configurado." },
      { status: 400 },
    );

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      await request.text(),
      signature,
      secret,
    );
  } catch {
    return Response.json({ error: "Assinatura inválida." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        const professionalId = session.metadata?.professional_id;
        if (professionalId)
          await recordStripeCheckoutEvent(
            event,
            professionalId,
            session.customer,
            session.subscription,
          );
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
        await syncStripeSubscription(
          event,
          event.data.object as Stripe.Subscription,
        );
        break;
      case "invoice.paid":
      case "invoice.payment_failed":
        await syncInvoiceSubscription(
          stripe,
          event,
          event.data.object as Stripe.Invoice,
        );
        break;
      default:
        break;
    }
  } catch {
    return Response.json(
      { error: "Não foi possível sincronizar o plano." },
      { status: 500 },
    );
  }

  return Response.json({ received: true });
}
