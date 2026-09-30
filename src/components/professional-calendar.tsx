import { CalendarDays, Clock3, MapPin } from "lucide-react";
import type { Booking } from "@/modules/marketplace/types";
import {
  addDays,
  formatDay,
  formatTime,
  localDate,
} from "@/modules/availability/engine";

export function ProfessionalCalendar({ bookings }: { bookings: Booking[] }) {
  const today = localDate();
  const days = Array.from({ length: 7 }, (_, index) => addDays(today, index));
  const active = bookings.filter((booking) =>
    ["pending", "confirmed", "in_progress"].includes(booking.status),
  );
  return (
    <section
      className="grid gap-4 rounded-2xl border border-line bg-paper p-5 shadow-soft"
      aria-labelledby="calendar-title"
    >
      <div className="flex items-center gap-2">
        <CalendarDays
          size={18}
          className="text-coral-dark"
          aria-hidden="true"
        />
        <div>
          <h2
            id="calendar-title"
            className="font-display text-lg font-extrabold text-forest"
          >
            Sua próxima semana
          </h2>
          <p className="text-sm text-copy">
            Uma visão rápida dos atendimentos e pedidos.
          </p>
        </div>
      </div>
      <div className="grid gap-2 md:grid-cols-7">
        {days.map((day) => {
          const items = active
            .filter((booking) => localDate(new Date(booking.start)) === day)
            .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
          return (
            <div
              key={day}
              className="min-h-28 rounded-xl border border-line bg-cream/60 p-3"
            >
              <p className="text-xs font-bold uppercase tracking-wide text-muted">
                {formatDay(day).split(" de ")[0]}
              </p>
              <p className="mt-1 font-display text-lg font-extrabold text-forest">
                {day.slice(8, 10)}
              </p>
              <div className="mt-3 grid gap-2">
                {items.length ? (
                  items.slice(0, 2).map((booking) => (
                    <div
                      key={booking.id}
                      className="rounded-lg bg-paper p-2 text-xs shadow-soft"
                    >
                      <strong className="block truncate text-forest">
                        {formatTime(booking.start)} · {booking.serviceTitle}
                      </strong>
                      <span className="mt-1 flex items-center gap-1 text-muted">
                        <Clock3 size={12} /> {booking.customerName || "Cliente"}
                      </span>
                      <span className="mt-1 flex items-center gap-1 text-muted">
                        <MapPin size={12} /> {booking.neighborhood}
                      </span>
                    </div>
                  ))
                ) : (
                  <span className="text-xs text-muted">Livre</span>
                )}
              </div>
              {items.length > 2 && (
                <p className="mt-2 text-xs font-bold text-coral-dark">
                  +{items.length - 2} atendimento(s)
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
