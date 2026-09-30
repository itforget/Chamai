import type { Booking } from "./types";

const DAY_MS = 86_400_000;

export type ProfessionalMetrics = {
  attendedLast30Days: number;
  requestsLast30Days: number;
  confirmedLast30Days: number;
  declinedLast30Days: number;
  estimatedRevenueLast30Days: number;
  completionRate: number | null;
  averageRating: number | null;
  averageDurationMinutes: number | null;
  upcomingNext7Days: number;
  cancellationsLast30Days: number;
  reviewsLast30Days: number;
};

export function professionalMetrics(
  bookings: Booking[],
  now = new Date(),
): ProfessionalMetrics {
  const currentTime = now.getTime();
  const thirtyDaysAgo = currentTime - 30 * DAY_MS;
  const sevenDaysAhead = currentTime + 7 * DAY_MS;
  const resolved = bookings.filter((booking) => {
    if (booking.status !== "completed" && booking.status !== "cancelled")
      return false;
    const resolvedAt = Date.parse(booking.updatedAt);
    return resolvedAt >= thirtyDaysAgo && resolvedAt <= currentTime;
  });
  const completed = resolved.filter(
    (booking) => booking.status === "completed",
  );
  const rated = completed.filter((booking) => booking.rating !== undefined);
  const durations = completed
    .map(
      (booking) =>
        (Date.parse(booking.end) - Date.parse(booking.start)) / 60_000,
    )
    .filter((duration) => duration > 0);

  const requestWindow = bookings.filter((booking) => {
    const createdAt = Date.parse(booking.createdAt);
    return createdAt >= thirtyDaysAgo && createdAt <= currentTime;
  });
  const confirmed = requestWindow.filter((booking) =>
    ["confirmed", "in_progress", "completed"].includes(booking.status),
  );
  const completedRevenue = completed.reduce(
    (total, booking) => total + booking.price,
    0,
  );

  return {
    attendedLast30Days: completed.length,
    requestsLast30Days: requestWindow.length,
    confirmedLast30Days: confirmed.length,
    declinedLast30Days: requestWindow.filter(
      (booking) => booking.status === "cancelled",
    ).length,
    estimatedRevenueLast30Days: completedRevenue,
    completionRate: resolved.length
      ? Math.round((completed.length / resolved.length) * 100)
      : null,
    averageRating: rated.length
      ? rated.reduce((total, booking) => total + (booking.rating || 0), 0) /
        rated.length
      : null,
    averageDurationMinutes: durations.length
      ? Math.round(
          durations.reduce((total, duration) => total + duration, 0) /
            durations.length,
        )
      : null,
    upcomingNext7Days: bookings.filter((booking) => {
      const startsAt = Date.parse(booking.start);
      return (
        booking.status === "confirmed" &&
        startsAt >= currentTime &&
        startsAt <= sevenDaysAhead
      );
    }).length,
    cancellationsLast30Days: resolved.filter(
      (booking) => booking.status === "cancelled",
    ).length,
    reviewsLast30Days: rated.length,
  };
}

export function durationMetric(minutes: number | null) {
  if (minutes === null) return "—";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}min`;
  return rest ? `${hours}h ${rest}min` : `${hours}h`;
}
