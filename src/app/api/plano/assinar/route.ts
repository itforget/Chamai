import { createClient } from "@/lib/supabase/server";
import {
  CheckoutConflict,
  openProfessionalCheckout,
} from "@/modules/billing/checkout";
import { createStripeClient, siteUrl, stripePriceId } from "@/lib/stripe";
import {
  isSubscriptionCurrent,
  loadViewerSubscription,
} from "@/modules/billing/subscription";

export const runtime = "nodejs";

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

    const url = await openProfessionalCheckout(
      stripe,
      professional,
      price.id,
      siteUrl(request),
    );
    return Response.json({ url });
  } catch (error) {
    if (error instanceof CheckoutConflict)
      return Response.json({ error: error.message }, { status: 409 });
    console.error("professional_checkout_failed");
    return Response.json(
      { error: "Não foi possível iniciar o pagamento. Tente novamente." },
      { status: 500 },
    );
  }
}
