import type { Booking } from "@/modules/marketplace/types";

const activeStatuses = new Set<Booking["status"]>([
  "pending",
  "confirmed",
  "in_progress",
]);

export function bookingIsUpcoming(booking: Booking, now: number): boolean {
  if (!activeStatuses.has(booking.status)) return false;
  return booking.status === "in_progress" || Date.parse(booking.start) >= now;
}

export function sortBookingsByStart(bookings: Booking[]): Booking[] {
  return [...bookings].sort(
    (a, b) => Date.parse(a.start) - Date.parse(b.start),
  );
}
