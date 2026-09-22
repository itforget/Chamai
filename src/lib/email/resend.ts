import "server-only";
import { BookingConfirmationEmail } from "@/emails/booking-confirmation";
import { resend } from "./client";

type ConfirmationEmail = {
  id: string;
  customerName: string;
  customerEmail: string | null;
  professionalName: string;
  serviceTitle: string;
  startsAt: string;
  neighborhood: string;
  address: string;
};

type EmailDelivery = {
  sent: boolean;
  configured: boolean;
};

function appointmentDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
}

export async function sendBookingConfirmationEmail(booking: ConfirmationEmail) {
  const from = process.env.RESEND_FROM_EMAIL;
  const siteUrl = process.env.SITE_URL;
  if (!resend || !from || !siteUrl || !booking.customerEmail)
    return {
      sent: false,
      configured: Boolean(resend && from && siteUrl),
    };

  const date = appointmentDate(booking.startsAt);
  try {
    const { data, error } = await resend.emails.send(
      {
        from,
        to: [booking.customerEmail],
        subject: `Agendamento confirmado: ${booking.serviceTitle}`,
        react: BookingConfirmationEmail({
          customerName: booking.customerName,
          professionalName: booking.professionalName,
          serviceTitle: booking.serviceTitle,
          appointmentDate: date,
          address: `${booking.address}, ${booking.neighborhood}, Brasília–DF`,
          siteUrl: new URL(siteUrl).origin,
        }),
      },
      { idempotencyKey: `booking-confirmed-${booking.id}` },
    );
    if (error) {
      console.error("Resend rejected booking confirmation", {
        bookingId: booking.id,
        error: error.message,
      });
      return { sent: false, configured: true } satisfies EmailDelivery;
    }
    console.info("Resend sent booking confirmation", {
      bookingId: booking.id,
      emailId: data?.id,
    });
    return { sent: true, configured: true } satisfies EmailDelivery;
  } catch (error) {
    console.error("Resend booking confirmation failed", {
      bookingId: booking.id,
      error,
    });
    return { sent: false, configured: true } satisfies EmailDelivery;
  }
}
