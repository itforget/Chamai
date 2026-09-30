"use client";

import { useCurrentTime } from "@/modules/availability/use-current-time";
import { CalendarDays, Clock3, Inbox, BellRing } from "lucide-react";
import type {
  Booking,
  ProfessionalSubscription,
} from "@/modules/marketplace/types";
import { formatDay, formatTime, money } from "@/modules/availability/engine";

export function ProfessionalAttention({
  bookings,
  subscription,
}: {
  bookings: Booking[];
  subscription?: ProfessionalSubscription;
}) {
  const now = useCurrentTime()?.getTime() ?? Number.POSITIVE_INFINITY;
  const pending = bookings.filter((booking) => booking.status === "pending");
  const upcoming = bookings
    .filter(
      (booking) =>
        booking.status === "confirmed" && Date.parse(booking.start) > now,
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
  const trialEnding =
    subscription?.status === "trial" && subscription.trialEndsAt;

  if (!pending.length && !upcoming && !trialEnding) return null;

  return (
    <section
      className="grid gap-3 rounded-2xl border border-line bg-paper p-5 shadow-soft"
      aria-labelledby="attention-title"
    >
      <div className="flex items-center gap-2">
        <BellRing size={18} className="text-coral-dark" aria-hidden="true" />
        <h2
          id="attention-title"
          className="font-display text-lg font-extrabold text-forest"
        >
          O que pede sua atenção
        </h2>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {pending.length > 0 && (
          <div className="flex items-start gap-3 rounded-xl bg-warning-bg p-3 text-sm">
            <Inbox
              size={18}
              className="mt-0.5 shrink-0 text-warning-text"
              aria-hidden="true"
            />
            <p>
              <strong>
                {pending.length}{" "}
                {pending.length === 1 ? "pedido aguarda" : "pedidos aguardam"}
              </strong>{" "}
              sua confirmação.
            </p>
          </div>
        )}
        {upcoming && (
          <div className="flex items-start gap-3 rounded-xl bg-mint p-3 text-sm text-forest">
            <CalendarDays
              size={18}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <p>
              Próximo:{" "}
              <strong>
                {formatDay(upcoming.start)} às {formatTime(upcoming.start)}
              </strong>{" "}
              · {upcoming.customerName || "Cliente"} · {money(upcoming.price)}
            </p>
          </div>
        )}
        {trialEnding && (
          <div className="flex items-start gap-3 rounded-xl bg-cream p-3 text-sm text-copy">
            <Clock3
              size={18}
              className="mt-0.5 shrink-0 text-coral-dark"
              aria-hidden="true"
            />
            <p>
              Seu período gratuito termina em{" "}
              <strong>{formatDay(subscription.trialEndsAt)}</strong>.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
