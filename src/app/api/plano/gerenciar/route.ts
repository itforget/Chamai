import { createClient } from "@/lib/supabase/server";
import { createStripeClient, siteUrl } from "@/lib/stripe";
import { loadViewerSubscription } from "@/modules/billing/subscription";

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
    const customerId = professional?.subscription?.stripe_customer_id;
    const stripe = createStripeClient();
    if (!stripe || !customerId)
      return Response.json(
        { error: "Ainda não há uma assinatura para gerenciar." },
        { status: 404 },
      );

    const portal = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${siteUrl(request)}/?professional=1`,
    });
    return Response.json({ url: portal.url });
  } catch {
    return Response.json(
      { error: "Não foi possível abrir o gerenciamento do plano." },
      { status: 500 },
    );
  }
}
