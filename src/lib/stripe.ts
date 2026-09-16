import "server-only";
import Stripe from "stripe";

export function createStripeClient() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return null;
  return new Stripe(secretKey, {
    apiVersion: "2026-08-26.dahlia",
    typescript: true,
  });
}

export function stripePriceId() {
  return process.env.STRIPE_PROFESSIONAL_PRICE_ID || null;
}

export function stripeWebhookSecret() {
  return process.env.STRIPE_WEBHOOK_SECRET || null;
}

export function siteUrl(request?: Request) {
  const configured = process.env.SITE_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === "http:" || url.protocol === "https:") {
        return url.origin;
      }
    } catch {
      // Usa a origem da requisição abaixo quando SITE_URL estiver inválida.
    }
  }
  if (request) return new URL(request.url).origin;
  return "http://localhost:3000";
}
