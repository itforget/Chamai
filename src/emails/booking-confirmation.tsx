import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

type BookingConfirmationEmailProps = {
  customerName: string;
  professionalName: string;
  serviceTitle: string;
  appointmentDate: string;
  address: string;
};

export function BookingConfirmationEmail({
  customerName,
  professionalName,
  serviceTitle,
  appointmentDate,
  address,
}: BookingConfirmationEmailProps) {
  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>Seu agendamento foi confirmado no Chamaí</Preview>
      <Body style={body}>
        <Container style={container}>
          <Heading style={heading}>Seu agendamento foi confirmado</Heading>
          <Text style={paragraph}>Olá, {customerName}.</Text>
          <Text style={paragraph}>
            <strong>{professionalName}</strong> confirmou o serviço{" "}
            <strong>{serviceTitle}</strong>.
          </Text>
          <Section style={details}>
            <Text style={detailLabel}>QUANDO</Text>
            <Text style={detailValue}>{appointmentDate}</Text>
            <Text style={detailLabel}>ONDE</Text>
            <Text style={detailValue}>{address}</Text>
          </Section>
          <Text style={paragraph}>
            Você pode acompanhar os detalhes em Chamaí.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const body = {
  backgroundColor: "#f7f0e4",
  color: "#183d33",
  fontFamily: "Arial, sans-serif",
  margin: "0",
  padding: "32px 16px",
};

const container = {
  backgroundColor: "#ffffff",
  border: "1px solid #e0d8c6",
  borderRadius: "16px",
  margin: "0 auto",
  maxWidth: "560px",
  padding: "32px",
};

const heading = {
  color: "#183d33",
  fontSize: "26px",
  lineHeight: "32px",
  margin: "0 0 20px",
};

const paragraph = {
  color: "#3e514a",
  fontSize: "16px",
  lineHeight: "24px",
  margin: "0 0 16px",
};

const details = {
  backgroundColor: "#edf5ef",
  borderRadius: "12px",
  margin: "24px 0",
  padding: "20px",
};

const detailLabel = {
  color: "#7a847e",
  fontSize: "11px",
  fontWeight: "700",
  letterSpacing: "1px",
  margin: "0 0 4px",
};

const detailValue = {
  color: "#183d33",
  fontSize: "16px",
  lineHeight: "24px",
  margin: "0 0 16px",
};
