import { BookingNotificationEmail } from "./booking-notification";

type BookingConfirmationEmailProps = {
  customerName: string;
  professionalName: string;
  serviceTitle: string;
  appointmentDate: string;
  address: string;
  siteUrl: string;
};

export function BookingConfirmationEmail({
  customerName,
  professionalName,
  serviceTitle,
  appointmentDate,
  address,
  siteUrl,
}: BookingConfirmationEmailProps) {
  return (
    <BookingNotificationEmail
      kind="confirmed"
      customerName={customerName}
      professionalName={professionalName}
      serviceTitle={serviceTitle}
      appointmentDate={appointmentDate}
      address={address}
      siteUrl={siteUrl}
    />
  );
}
