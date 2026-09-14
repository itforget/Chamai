import type Stripe from "stripe";
import { createStripeClient, stripeWebhookSecret } from "@/lib/stripe";
import {
  saveCheckoutReference,
  syncStripeSubscription,
} from "@/modules/billing/subscription";

export const runtime = "nodejs";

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
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const professionalId = session.metadata?.professional_id;
        if (professionalId)
          await saveCheckoutReference(
            professionalId,
            session.customer,
            session.subscription,
          );
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncStripeSubscription(event.data.object as Stripe.Subscription);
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
