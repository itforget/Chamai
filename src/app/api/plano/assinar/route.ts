import { createClient } from "@/lib/supabase/server";
import { randomBytes } from "node:crypto";
import { createStripeClient, siteUrl, stripePriceId } from "@/lib/stripe";
import {
  isSubscriptionCurrent,
  loadViewerSubscription,
  saveStripeCustomer,
} from "@/modules/billing/subscription";

export const runtime = "nodejs";

function checkoutIntegrationIdentifier() {
  const suffix = [...randomBytes(8)]
    .map((byte) => String.fromCharCode(97 + (byte % 26)))
    .join("");
  return `chamai_professional_plan_${suffix}`;
}

export async function POST(request: Request) {
  try {
    const client = await createClient();
    const {
      data: { user },
    } = (await client?.auth.getUser()) || { data: { user: null } };
    if (!user)
      return Response.json(
        { error: "Entre na sua conta para continuar." },
        { status: 401 },
      );

    const professional = await loadViewerSubscription(user.id);
    if (!professional)
      return Response.json(
        { error: "Crie seu perfil profissional antes de assinar." },
        { status: 404 },
      );
    if (isSubscriptionCurrent(professional.subscription))
      return Response.json(
        { error: "Seu plano já está ativo." },
        { status: 409 },
      );

    const stripe = createStripeClient();
    const priceId = stripePriceId();
    if (!stripe || !priceId)
      return Response.json(
        { error: "O pagamento online está sendo configurado." },
        { status: 503 },
      );

    const price = await stripe.prices.retrieve(priceId);
    if (
      !price.active ||
      price.currency !== "brl" ||
      price.unit_amount !== 8_000 ||
      price.recurring?.interval !== "month" ||
      price.recurring.interval_count !== 1
    ) {
      return Response.json(
        { error: "O plano mensal está configurado incorretamente." },
        { status: 503 },
      );
    }

    let customerId = professional.subscription?.stripe_customer_id || null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email || undefined,
        name: professional.displayName,
        metadata: { professional_id: professional.id },
      });
      customerId = customer.id;
      await saveStripeCustomer(professional.id, customerId);
    }

    const url = siteUrl(request);
    const checkout = await stripe.checkout.sessions.create({
      mode: "subscription",
      integration_identifier: checkoutIntegrationIdentifier(),
      customer: customerId,
      client_reference_id: professional.id,
      line_items: [{ price: price.id, quantity: 1 }],
      metadata: { professional_id: professional.id },
      subscription_data: { metadata: { professional_id: professional.id } },
      success_url: `${url}/?professional=1&billing=success`,
      cancel_url: `${url}/?professional=1&billing=cancelled`,
    });
    if (!checkout.url) throw new Error("CHECKOUT_URL_MISSING");
    return Response.json({ url: checkout.url });
  } catch {
    return Response.json(
      { error: "Não foi possível iniciar o pagamento. Tente novamente." },
      { status: 500 },
    );
  }
}
