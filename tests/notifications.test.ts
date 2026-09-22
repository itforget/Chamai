import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  send: vi.fn(),
  update: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: mocks.rpc,
    from: () => ({ update: mocks.update }),
  }),
}));
vi.mock("@/lib/email/client", () => ({
  resend: { emails: { send: mocks.send } },
}));
import { dispatchBookingNotifications } from "@/modules/notifications/worker";
import { POST } from "@/app/api/internal/notifications/route";

const job = {
  id: "notice-1",
  kind: "requested",
  recipient_email: "pro@example.com",
  lease_token: "lease-1",
  delivery_payload: null,
  payload: {
    serviceTitle: "Limpeza",
    professionalName: "Ana",
    customerName: "Cliente",
    customerPhone: "61999998888",
    startsAt: "2030-01-01T13:00:00Z",
    reason: null,
  },
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("RESEND_FROM_EMAIL", "Chamaí <test@example.com>");
  vi.stubEnv("SITE_URL", "https://chamai.example");
  vi.stubEnv("NOTIFICATIONS_CRON_SECRET", "x".repeat(32));
  mocks.rpc.mockImplementation(async (name) => ({
    data: name === "claim_booking_notifications" ? [job] : null,
    error: null,
  }));
  mocks.update.mockImplementation(() => ({
    eq: () => ({
      eq: () => ({
        select: () => ({
          maybeSingle: async () => ({ data: { id: job.id }, error: null }),
        }),
      }),
    }),
  }));
  mocks.send.mockResolvedValue({ data: { id: "email-1" }, error: null });
});
describe("entrega durável de avisos", () => {
  it("envia pedido ao profissional usando chave estável", async () => {
    expect(await dispatchBookingNotifications()).toEqual({
      sent: 1,
      failed: 0,
    });
    expect(mocks.send.mock.calls[0][0].to).toEqual(["pro@example.com"]);
    expect(mocks.send.mock.calls[0][0].text).toContain("30 minutos");
    expect(mocks.send.mock.calls[0][0].text).toContain(
      "WhatsApp do cliente: (61) 99999-8888",
    );
    expect(mocks.send.mock.calls[0][0].html).toContain(
      "https://chamai.example/chamai-logo-email.png",
    );
    expect(mocks.send.mock.calls[0][0].html).toContain(
      "Você recebeu um novo pedido",
    );
    expect(mocks.send.mock.calls[0][0].html).toContain("#183f35");
    expect(mocks.send.mock.calls[0][0].html).toContain("(61) 99999-8888");
    expect(mocks.send.mock.calls[0][1]).toEqual({
      idempotencyKey: "booking-notification-notice-1",
    });
    expect(mocks.rpc).toHaveBeenCalledWith("finish_booking_notification", {
      p_id: job.id,
      p_token: job.lease_token,
      p_sent: true,
    });
  });
  it.each(["response", "exception"])(
    "preserva aviso para nova tentativa após falha %s",
    async (failure) => {
      if (failure === "exception")
        mocks.send.mockRejectedValue(new Error("network"));
      else
        mocks.send.mockResolvedValue({
          data: null,
          error: { message: "temporarily unavailable" },
        });
      expect(await dispatchBookingNotifications()).toEqual({
        sent: 0,
        failed: 1,
      });
      expect(mocks.rpc).toHaveBeenCalledWith("finish_booking_notification", {
        p_id: job.id,
        p_token: job.lease_token,
        p_sent: false,
      });
    },
  );
  it("não envia se não conseguiu persistir o conteúdo idempotente", async () => {
    mocks.update.mockImplementation(() => ({
      eq: () => ({
        eq: () => ({
          select: () => ({
            maybeSingle: async () => ({ data: null, error: true }),
          }),
        }),
      }),
    }));
    expect(await dispatchBookingNotifications()).toEqual({
      sent: 0,
      failed: 1,
    });
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("recusa worker sem segredo e não consulta fila", async () => {
    const response = await POST(
      new Request("https://chamai.example/api/internal/notifications", {
        method: "POST",
      }),
    );
    expect(response.status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("retorna falha ao agendador quando o provedor rejeita o envio", async () => {
    mocks.send.mockResolvedValue({ data: null, error: {} });
    const response = await POST(
      new Request("https://chamai.example/api/internal/notifications", {
        method: "POST",
        headers: { authorization: "Bearer " + "x".repeat(32) },
      }),
    );
    expect(response.status).toBe(503);
  });
});
