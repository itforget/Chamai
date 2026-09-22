import type { CSSProperties } from "react";
import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components";

export type BookingNotificationKind = "requested" | "confirmed" | "cancelled";

type BookingNotificationEmailProps = {
  kind: BookingNotificationKind;
  serviceTitle: string;
  professionalName: string;
  customerName: string;
  appointmentDate: string;
  siteUrl: string;
  customerPhone?: string;
  reason?: string | null;
  address?: string;
};

const contentByKind = {
  requested: {
    badge: "NOVO PEDIDO",
    title: "Você recebeu um novo pedido",
    preview: "Um cliente quer agendar um serviço com você no Chamaí",
    guidance:
      "Confirme ou recuse pelo painel. O pedido fica disponível por 30 minutos após a solicitação.",
    action: "Responder ao pedido",
  },
  confirmed: {
    badge: "CONFIRMADO",
    title: "Seu agendamento está confirmado",
    preview: "Seu atendimento foi confirmado no Chamaí",
    guidance:
      "O atendimento já está reservado. Você pode acompanhar todos os detalhes pela sua conta.",
    action: "Ver agendamento",
  },
  cancelled: {
    badge: "CANCELADO",
    title: "Este agendamento foi cancelado",
    preview: "Uma atualização sobre seu agendamento no Chamaí",
    guidance:
      "O horário foi liberado. Consulte o histórico para rever os detalhes do atendimento.",
    action: "Ver histórico",
  },
} satisfies Record<
  BookingNotificationKind,
  {
    badge: string;
    title: string;
    preview: string;
    guidance: string;
    action: string;
  }
>;

export function BookingNotificationEmail({
  kind,
  serviceTitle,
  professionalName,
  customerName,
  appointmentDate,
  siteUrl,
  customerPhone,
  reason,
  address,
}: BookingNotificationEmailProps) {
  const content = contentByKind[kind];
  const origin = siteUrl.replace(/\/$/, "");
  const recipientName =
    kind === "requested"
      ? professionalName
      : kind === "confirmed"
        ? customerName
        : null;

  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>{content.preview}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={header}>
            <Img
              src={`${origin}/chamai-logo-email.png`}
              width="162"
              height="54"
              alt="Chamaí"
              style={logo}
            />
            <Text style={brandLine}>SERVIÇOS PERTO DE VOCÊ</Text>
          </Section>

          <Section style={main}>
            <Text style={badge}>{content.badge}</Text>
            <Heading style={heading}>{content.title}</Heading>
            <Text style={paragraph}>
              {recipientName ? `Olá, ${recipientName}.` : "Olá!"}
            </Text>
            <Text style={paragraph}>{content.guidance}</Text>

            <Section style={ticket}>
              <Text style={ticketLabel}>SERVIÇO</Text>
              <Text style={serviceValue}>{serviceTitle}</Text>
              <Hr style={ticketDivider} />
              <Row>
                <Column style={detailColumn}>
                  <Text style={detailLabel}>QUANDO</Text>
                  <Text style={detailValue}>{appointmentDate}</Text>
                </Column>
              </Row>
              <Row>
                <Column style={peopleColumn}>
                  <Text style={detailLabel}>PROFISSIONAL</Text>
                  <Text style={detailValue}>{professionalName}</Text>
                </Column>
                <Column style={peopleColumn}>
                  <Text style={detailLabel}>CLIENTE</Text>
                  <Text style={detailValue}>{customerName}</Text>
                </Column>
              </Row>
              {customerPhone ? (
                <Row>
                  <Column style={detailColumn}>
                    <Text style={detailLabel}>WHATSAPP DO CLIENTE</Text>
                    <Text style={detailValue}>{customerPhone}</Text>
                  </Column>
                </Row>
              ) : null}
              {address ? (
                <Row>
                  <Column style={detailColumn}>
                    <Text style={detailLabel}>LOCAL</Text>
                    <Text style={detailValue}>{address}</Text>
                  </Column>
                </Row>
              ) : null}
              {reason ? (
                <Row>
                  <Column style={reasonColumn}>
                    <Text style={detailLabel}>MOTIVO</Text>
                    <Text style={reasonValue}>{reason}</Text>
                  </Column>
                </Row>
              ) : null}
            </Section>

            <Button href={origin} style={button}>
              {content.action}
            </Button>
            <Text style={fallbackLink}>
              Se o botão não abrir, acesse: {origin}
            </Text>
          </Section>

          <Section style={footer}>
            <Text style={footerText}>
              Chamaí · Cuidado e serviços perto de você.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const body: CSSProperties = {
  backgroundColor: "#f3efe5",
  color: "#183f35",
  fontFamily: "Arial, Helvetica, sans-serif",
  margin: 0,
  padding: "32px 12px",
};

const container: CSSProperties = {
  backgroundColor: "#fffefb",
  border: "1px solid #dfd8c9",
  borderRadius: "20px",
  boxShadow: "0 8px 24px rgba(24, 63, 53, 0.08)",
  margin: "0 auto",
  maxWidth: "600px",
  overflow: "hidden",
};

const header: CSSProperties = {
  backgroundColor: "#183f35",
  padding: "28px 36px 24px",
};

const logo: CSSProperties = {
  display: "block",
  height: "auto",
  margin: 0,
  maxWidth: "162px",
};

const brandLine: CSSProperties = {
  color: "#b9d7c6",
  fontSize: "10px",
  fontWeight: 700,
  letterSpacing: "1.8px",
  lineHeight: "16px",
  margin: "8px 0 0",
};

const main: CSSProperties = {
  padding: "36px",
};

const badge: CSSProperties = {
  backgroundColor: "#fce1d8",
  borderRadius: "999px",
  color: "#9a402c",
  display: "inline-block",
  fontSize: "11px",
  fontWeight: 700,
  letterSpacing: "1.2px",
  lineHeight: "16px",
  margin: "0 0 16px",
  padding: "6px 10px",
};

const heading: CSSProperties = {
  color: "#183f35",
  fontSize: "30px",
  fontWeight: 700,
  letterSpacing: "-0.6px",
  lineHeight: "37px",
  margin: "0 0 20px",
};

const paragraph: CSSProperties = {
  color: "#3f514c",
  fontSize: "16px",
  lineHeight: "25px",
  margin: "0 0 14px",
};

const ticket: CSSProperties = {
  backgroundColor: "#faf8f2",
  border: "1px solid #e3ddcf",
  borderLeft: "5px solid #ee7856",
  borderRadius: "12px",
  margin: "26px 0 28px",
  padding: "22px 22px 8px",
};

const ticketLabel: CSSProperties = {
  color: "#75827e",
  fontSize: "10px",
  fontWeight: 700,
  letterSpacing: "1.2px",
  lineHeight: "14px",
  margin: "0 0 5px",
};

const serviceValue: CSSProperties = {
  color: "#183f35",
  fontSize: "21px",
  fontWeight: 700,
  lineHeight: "27px",
  margin: 0,
};

const ticketDivider: CSSProperties = {
  borderColor: "#ddd6c7",
  borderStyle: "solid",
  borderWidth: "1px 0 0",
  margin: "18px 0",
};

const detailColumn: CSSProperties = {
  padding: "0 10px 14px 0",
  verticalAlign: "top",
};

const peopleColumn: CSSProperties = {
  padding: "0 16px 14px 0",
  verticalAlign: "top",
  width: "50%",
};

const reasonColumn: CSSProperties = {
  backgroundColor: "#fcebe5",
  borderRadius: "8px",
  padding: "12px",
};

const detailLabel: CSSProperties = {
  color: "#75827e",
  fontSize: "10px",
  fontWeight: 700,
  letterSpacing: "1px",
  lineHeight: "14px",
  margin: "0 0 4px",
};

const detailValue: CSSProperties = {
  color: "#183f35",
  fontSize: "15px",
  fontWeight: 600,
  lineHeight: "22px",
  margin: 0,
};

const reasonValue: CSSProperties = {
  color: "#703628",
  fontSize: "15px",
  lineHeight: "22px",
  margin: 0,
};

const button: CSSProperties = {
  backgroundColor: "#ee7856",
  borderRadius: "10px",
  color: "#ffffff",
  display: "block",
  fontSize: "16px",
  fontWeight: 700,
  lineHeight: "20px",
  padding: "15px 24px",
  textAlign: "center",
  textDecoration: "none",
};

const fallbackLink: CSSProperties = {
  color: "#75827e",
  fontSize: "12px",
  lineHeight: "18px",
  margin: "14px 0 0",
  overflowWrap: "anywhere",
};

const footer: CSSProperties = {
  backgroundColor: "#eef3ed",
  borderTop: "1px solid #dde7df",
  padding: "18px 36px",
};

const footerText: CSSProperties = {
  color: "#587068",
  fontSize: "12px",
  lineHeight: "18px",
  margin: 0,
};
