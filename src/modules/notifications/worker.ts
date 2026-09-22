import "server-only";
import { render } from "@react-email/components";
import { BookingNotificationEmail } from "@/emails/booking-notification";
import { createAdminClient } from "@/lib/supabase/admin";
import { resend } from "@/lib/email/client";
import { formatBrazilianPhone } from "@/lib/phone";

type Notification = {
  id: string;
  kind: "requested" | "confirmed" | "cancelled";
  recipient_email: string;
  lease_token: string;
  delivery_payload: {
    from: string;
    to: string[];
    subject: string;
    text: string;
    html: string;
  } | null;
  payload: {
    serviceTitle: string;
    professionalName: string;
    customerName: string;
    customerPhone?: string;
    startsAt: string;
    reason: string | null;
  };
};

export function notificationMessage(job: Notification, url: string) {
  const title = {
    requested: "Novo pedido de agendamento",
    confirmed: "Agendamento confirmado",
    cancelled: "Agendamento cancelado",
  }[job.kind];
  const date = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(job.payload.startsAt));
  const guidance =
    job.kind === "requested"
      ? "Entre no painel para confirmar ou recusar. Pedidos pendentes expiram em 30 minutos após a solicitação."
      : job.kind === "cancelled"
        ? "O horário foi liberado. Consulte o histórico para mais detalhes."
        : "Consulte os detalhes do atendimento na sua conta.";
  return {
    subject: title + ": " + job.payload.serviceTitle,
    text: [
      title,
      job.payload.serviceTitle,
      date,
      "Profissional: " + job.payload.professionalName,
      "Cliente: " + job.payload.customerName,
      job.kind === "requested" && job.payload.customerPhone
        ? "WhatsApp do cliente: " +
          formatBrazilianPhone(job.payload.customerPhone)
        : "",
      job.payload.reason ? "Motivo: " + job.payload.reason : "",
      guidance,
      url,
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

export async function dispatchBookingNotifications(limit = 10) {
  const admin = createAdminClient();
  const from = process.env.RESEND_FROM_EMAIL;
  const site = process.env.SITE_URL;
  if (!admin || !resend || !from || !site) {
    throw new Error("NOTIFICATION_CONFIGURATION_REQUIRED");
  }
  // Congela os parâmetros antes do primeiro envio para preservar a
  // idempotência mesmo se o remetente ou SITE_URL mudar durante novas tentativas.
  const url = new URL(site).origin;
  const { data, error } = await admin.rpc("claim_booking_notifications", {
    p_limit: limit,
  });
  if (error) throw new Error("NOTIFICATION_CLAIM_FAILED");
  let sent = 0;
  let failed = 0;
  for (const job of (data || []) as Notification[]) {
    let delivered = false;
    try {
      const envelope = job.delivery_payload || {
        from,
        to: [job.recipient_email],
        ...notificationMessage(job, url),
        html: await render(
          BookingNotificationEmail({
            kind: job.kind,
            serviceTitle: job.payload.serviceTitle,
            professionalName: job.payload.professionalName,
            customerName: job.payload.customerName,
            customerPhone:
              job.kind === "requested" && job.payload.customerPhone
                ? formatBrazilianPhone(job.payload.customerPhone)
                : undefined,
            appointmentDate: new Intl.DateTimeFormat("pt-BR", {
              dateStyle: "full",
              timeStyle: "short",
              timeZone: "America/Sao_Paulo",
            }).format(new Date(job.payload.startsAt)),
            reason: job.payload.reason,
            siteUrl: url,
          }),
        ),
      };
      if (!job.delivery_payload) {
        const { data: saved, error: saveError } = await admin
          .from("booking_notifications")
          .update({ delivery_payload: envelope })
          .eq("id", job.id)
          .eq("lease_token", job.lease_token)
          .select("id")
          .maybeSingle();
        if (saveError || !saved)
          throw new Error("NOTIFICATION_ENVELOPE_FAILED");
      }
      const result = await resend.emails.send(envelope, {
        idempotencyKey: "booking-notification-" + job.id,
      });
      delivered = !result.error && Boolean(result.data?.id);
    } catch {
      // A fila preserva o aviso; não registrar e-mail, endereço ou corpo.
    }
    const { error: finishError } = await admin.rpc(
      "finish_booking_notification",
      {
        p_id: job.id,
        p_token: job.lease_token,
        p_sent: delivered,
      },
    );
    if (finishError) throw new Error("NOTIFICATION_ACK_FAILED");
    if (delivered) sent++;
    else failed++;
  }
  if (failed)
    console.error("booking_notification_delivery_failed", { count: failed });
  return { sent, failed };
}
