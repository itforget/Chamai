import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  update: vi.fn(),
  saveCustomer: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: mocks.rpc,
    from: () => ({ update: mocks.update }),
  }),
}));
vi.mock("@/modules/billing/subscription", () => ({
  saveStripeCustomer: mocks.saveCustomer,
}));
import type Stripe from "stripe";
import { openProfessionalCheckout } from "@/modules/billing/checkout";

const professional = {
  id: "pro-1",
  subscription: { stripe_customer_id: "cus-1" },
};
let attempt: Record<string, unknown>;
function stripeFixture(subscriptions: Array<{ status: string }> = []) {
  return {
    customers: { create: vi.fn().mockResolvedValue({ id: "cus-1" }) },
    subscriptions: {
      list: () =>
        (async function* () {
          yield* subscriptions;
        })(),
    },
    checkout: {
      sessions: {
        create: vi
          .fn()
          .mockResolvedValue({
            id: "cs-1",
            status: "open",
            url: "https://checkout.stripe.com/test",
          }),
        retrieve: vi
          .fn()
          .mockResolvedValue({
            id: "cs-1",
            status: "open",
            url: "https://checkout.stripe.com/test",
          }),
        list: () => (async function* () {})(),
      },
    },
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  attempt = {
    professional_id: "pro-1",
    attempt_id: "attempt-1",
    customer_id: "cus-1",
    price_id: "price-1",
    site_url: "https://chamai.example",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    session_id: null,
  };
  mocks.rpc.mockResolvedValue({ data: [attempt], error: null });
  mocks.update.mockImplementation(() => ({
    eq: () => ({ eq: async () => ({ error: null }) }),
  }));
});
describe("checkout profissional", () => {
  it("duas chamadas usam a mesma chave e parâmetros de pagamento", async () => {
    const stripe = stripeFixture();
    const result = await Promise.all(
      [1, 2].map(() =>
        openProfessionalCheckout(
          stripe as unknown as Stripe,
          professional,
          "price-1",
          "https://chamai.example",
        ),
      ),
    );
    expect(result[0]).toBe(result[1]);
    expect(stripe.checkout.sessions.create.mock.calls[0]).toEqual(
      stripe.checkout.sessions.create.mock.calls[1],
    );
    expect(stripe.checkout.sessions.create.mock.calls[0][1]).toEqual({
      idempotencyKey: "chamai-checkout-attempt-1",
    });
  });
  it("reutiliza sessão persistida sem criar outra", async () => {
    attempt.session_id = "cs-1";
    const stripe = stripeFixture();
    await openProfessionalCheckout(
      stripe as unknown as Stripe,
      professional,
      "price-1",
      "https://chamai.example",
    );
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });
  it.each(["active", "past_due", "unpaid", "incomplete", "trialing"])(
    "bloqueia nova cobrança com assinatura %s",
    async (status) => {
      const stripe = stripeFixture([{ status }]);
      await expect(
        openProfessionalCheckout(
          stripe as unknown as Stripe,
          professional,
          "price-1",
          "https://chamai.example",
        ),
      ).rejects.toThrow("Gerenciar pagamento");
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    },
  );
  it("não cria outra sessão quando pagamento foi concluído antes do webhook", async () => {
    attempt.session_id = "cs-1";
    const stripe = stripeFixture();
    stripe.checkout.sessions.retrieve.mockResolvedValue({
      id: "cs-1",
      status: "complete",
      url: "",
    });
    await expect(
      openProfessionalCheckout(
        stripe as unknown as Stripe,
        professional,
        "price-1",
        "https://chamai.example",
      ),
    ).rejects.toThrow("já foi enviado");
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });
  it("recupera erro de gravação com a mesma chave na nova tentativa", async () => {
    const stripe = stripeFixture();
    mocks.update.mockImplementationOnce(() => ({
      eq: () => ({ eq: async () => ({ error: true }) }),
    }));
    await expect(
      openProfessionalCheckout(
        stripe as unknown as Stripe,
        professional,
        "price-1",
        "https://chamai.example",
      ),
    ).rejects.toThrow("CHECKOUT_STORAGE_FAILED");
    await openProfessionalCheckout(
      stripe as unknown as Stripe,
      professional,
      "price-1",
      "https://chamai.example",
    );
    expect(stripe.checkout.sessions.create.mock.calls[0]).toEqual(
      stripe.checkout.sessions.create.mock.calls[1],
    );
  });
});
