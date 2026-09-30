export type PendingBookingIntent = {
  serviceId: string;
  day: string;
  slot: string;
  rescheduleBookingId?: string;
};

const storageKey = "chamai:pending-booking-intent";

export function savePendingBookingIntent(intent: PendingBookingIntent): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(storageKey, JSON.stringify(intent));
}

export function readPendingBookingIntent(): PendingBookingIntent | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(storageKey);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingBookingIntent>;
    if (
      typeof value.serviceId !== "string" ||
      typeof value.day !== "string" ||
      typeof value.slot !== "string"
    )
      return null;
    return {
      serviceId: value.serviceId,
      day: value.day,
      slot: value.slot,
      ...(typeof value.rescheduleBookingId === "string"
        ? { rescheduleBookingId: value.rescheduleBookingId }
        : {}),
    };
  } catch {
    return null;
  }
}

export function clearPendingBookingIntent(): void {
  if (typeof window !== "undefined")
    window.sessionStorage.removeItem(storageKey);
}
