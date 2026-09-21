import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveStripeCustomer } from "./subscription";

type Attempt = {
  professional_id: string;
  attempt_id: string;
  customer_id: string;
  price_id: string;
  site_url: string;
  session_id: string | null;
  expires_at: number;
  created_at: string;
};

export class CheckoutConflict extends Error {}
export async function openProfessionalCheckout(
  stripe: Stripe,
  professional: {
    id: string;
    subscription: { stripe_customer_id: string | null } | null;
  },
  priceId: string,
  siteUrl: string,
) {
  const admin = createAdminClient();
  if (!admin) throw new Error("BILLING_CONFIGURATION_REQUIRED");
  let customerId = professional.subscription?.stripe_customer_id;
  if (!customerId) {
    // Só parâmetros estáveis: duas abas usam exatamente a mesma requisição.
    const customer = await stripe.customers.create(
      {
        metadata: { professional_id: professional.id },
      },
      { idempotencyKey: "chamai-customer-" + professional.id },
    );
    customerId = customer.id;
    await saveStripeCustomer(professional.id, customerId);
  }
  // Consulta a Stripe também quando o webhook ainda não chegou ou o plano
  // está inadimplente. Nesses casos, o usuário deve gerenciar a assinatura.
  for await (const subscription of stripe.subscriptions.list({
    customer: customerId,
    status: "all",
    limit: 100,
  })) {
    if (!["canceled", "incomplete_expired"].includes(subscription.status)) {
      throw new CheckoutConflict(
        "Você já tem uma assinatura. Use Gerenciar pagamento para consultar ou regularizar.",
      );
    }
  }

  for (let retry = 0; retry < 2; retry++) {
    const { data, error } = await admin.rpc("get_checkout_attempt", {
      p_professional_id: professional.id,
      p_customer_id: customerId,
      p_price_id: priceId,
      p_site_url: siteUrl,
    });
    const attempt = data?.[0] as Attempt | undefined;
    if (error || !attempt) throw new Error("CHECKOUT_LOCK_FAILED");

    let session: Stripe.Checkout.Session | undefined;
    if (attempt.session_id) {
      session = await stripe.checkout.sessions.retrieve(attempt.session_id);
    } else if (attempt.expires_at <= Math.floor(Date.now() / 1000) + 1800) {
      // Recuperação quando a Stripe criou a sessão e o processo caiu antes
      // de persistir seu ID. Falha fechada se não for possível reconciliar.
      for await (const candidate of stripe.checkout.sessions.list({
        customer: attempt.customer_id,
        limit: 100,
      })) {
        if (candidate.metadata?.checkout_attempt_id === attempt.attempt_id) {
          session = candidate;
          break;
        }
      }
      if (!session && attempt.expires_at <= Math.floor(Date.now() / 1000)) {
        const { error: releaseError } = await admin.rpc(
          "release_checkout_attempt",
          {
            p_professional_id: professional.id,
            p_attempt_id: attempt.attempt_id,
          },
        );
        if (releaseError) throw new Error("CHECKOUT_RELEASE_FAILED");
        continue;
      }
      if (!session) {
        throw new CheckoutConflict(
          "O pagamento anterior está sendo reconciliado. Tente novamente mais tarde ou fale com o suporte.",
        );
      }
    } else {
      session = await stripe.checkout.sessions.create(
        {
          mode: "subscription",
          customer: attempt.customer_id,
          client_reference_id: professional.id,
          expires_at: Number(attempt.expires_at),
          line_items: [{ price: attempt.price_id, quantity: 1 }],
          metadata: {
            professional_id: professional.id,
            checkout_attempt_id: attempt.attempt_id,
          },
          subscription_data: { metadata: { professional_id: professional.id } },
          success_url: attempt.site_url + "/?professional=1&billing=success",
          cancel_url: attempt.site_url + "/?professional=1&billing=cancelled",
        },
        { idempotencyKey: "chamai-checkout-" + attempt.attempt_id },
      );
    }

    if (session.status === "complete") {
      throw new CheckoutConflict(
        "Seu pagamento já foi enviado. Aguarde a atualização do plano.",
      );
    }
    if (session.status === "expired") {
      const { error: releaseError } = await admin.rpc(
        "release_checkout_attempt",
        {
          p_professional_id: professional.id,
          p_attempt_id: attempt.attempt_id,
        },
      );
      if (releaseError) throw new Error("CHECKOUT_RELEASE_FAILED");
      continue;
    }
    if (!session.url) throw new Error("CHECKOUT_URL_MISSING");
    const { error: saveError } = await admin
      .from("billing_checkout_attempts")
      .update({ session_id: session.id })
      .eq("professional_id", professional.id)
      .eq("attempt_id", attempt.attempt_id);
    if (saveError) throw new Error("CHECKOUT_STORAGE_FAILED");
    return session.url;
  }
  throw new CheckoutConflict("O pagamento anterior expirou. Tente novamente.");
}
