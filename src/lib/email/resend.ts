import "server-only";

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

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return entities[character];
  });
}

function appointmentDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
}

export async function sendBookingConfirmationEmail(booking: ConfirmationEmail) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from || !booking.customerEmail) return { sent: false };

  const date = appointmentDate(booking.startsAt);
  const customer = escapeHtml(booking.customerName);
  const professional = escapeHtml(booking.professionalName);
  const service = escapeHtml(booking.serviceTitle);
  const address = escapeHtml(
    `${booking.address}, ${booking.neighborhood}, Brasília–DF`,
  );
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `booking-confirmed-${booking.id}`,
    },
    body: JSON.stringify({
      from,
      to: [booking.customerEmail],
      subject: `Agendamento confirmado: ${booking.serviceTitle}`,
      text: `Olá, ${booking.customerName}. ${booking.professionalName} confirmou ${booking.serviceTitle} para ${date}. Endereço: ${booking.address}, ${booking.neighborhood}, Brasília–DF.`,
      html: `<main style="font-family:Arial,sans-serif;color:#183d33;line-height:1.5"><h1>Seu agendamento foi confirmado</h1><p>Olá, ${customer}.</p><p><strong>${professional}</strong> confirmou o serviço <strong>${service}</strong>.</p><p><strong>Quando:</strong> ${escapeHtml(date)}<br><strong>Onde:</strong> ${address}</p><p>Você pode acompanhar os detalhes em Chamaí.</p></main>`,
    }),
  });
  return { sent: response.ok };
}
