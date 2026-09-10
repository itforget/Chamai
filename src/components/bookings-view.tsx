"use client";
import { useState, useTransition } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Star,
} from "lucide-react";
import { formatDay, formatTime, money } from "@/modules/availability/engine";
import { changeBookingStatus, reviewBooking } from "@/modules/bookings/actions";
import type { Booking, BookingStatus } from "@/modules/marketplace/types";
import { Dialog } from "./dialog";

const statusLabels: Record<BookingStatus, string> = {
  confirmed: "Confirmado",
  in_progress: "Em andamento",
  completed: "Concluído",
  cancelled: "Cancelado",
};

export function BookingsView({
  bookings,
  professional = false,
  onExplore,
  onRefresh,
}: {
  bookings: Booking[];
  professional?: boolean;
  onExplore: () => void;
  onRefresh: () => void;
}) {
  const [tab, setTab] = useState("upcoming");
  const [target, setTarget] = useState<Booking | null>(null);
  const [intent, setIntent] = useState<"cancel" | "review">("cancel");
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const shown = bookings
    .filter((b) =>
      tab === "upcoming"
        ? ["confirmed", "in_progress"].includes(b.status)
        : ["completed", "cancelled"].includes(b.status),
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  function change(booking: Booking, status: BookingStatus) {
    startTransition(async () => {
      try {
        const result = await changeBookingStatus(booking.id, status);
        if (!result.ok) {
          setMessage(result.message);
          return;
        }
        setTarget(null);
        setMessage(
          status === "cancelled"
            ? "Agendamento cancelado. O horário foi liberado."
            : "Status atualizado.",
        );
        onRefresh();
      } catch {
        setMessage("Não foi possível atualizar. Tente novamente.");
      }
    });
  }

  return (
    <div className="bookings-view">
      <div className="tabs" aria-label="Filtrar agendamentos">
        <button
          className={tab === "upcoming" ? "active" : ""}
          onClick={() => setTab("upcoming")}
        >
          Próximos atendimentos{" "}
          <span>
            {
              bookings.filter((b) =>
                ["confirmed", "in_progress"].includes(b.status),
              ).length
            }
          </span>
        </button>
        <button
          className={tab === "history" ? "active" : ""}
          onClick={() => setTab("history")}
        >
          Histórico
        </button>
      </div>
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      {!shown.length ? (
        <div className="empty-state">
          <div className="empty-icon">
            <CalendarDays size={34} />
          </div>
          <h3>
            {tab === "upcoming"
              ? "Sua agenda está livre por aqui."
              : "Cada cuidado conta uma história."}
          </h3>
          <p>
            {professional
              ? "Seus atendimentos aparecerão aqui quando um cliente agendar."
              : tab === "upcoming"
                ? "Encontre alguém para cuidar da sua casa e reserve o melhor horário."
                : "Seus atendimentos concluídos e cancelados aparecerão aqui."}
          </p>
          {!professional && (
            <button className="button primary" onClick={onExplore}>
              Encontrar um profissional <ArrowRight size={17} />
            </button>
          )}
        </div>
      ) : (
        <div className="booking-list">
          {shown.map((booking) => (
            <article className="booking-card" key={booking.id}>
              <div className="booking-date">
                <strong>
                  {new Date(booking.start).toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    timeZone: "America/Sao_Paulo",
                  })}
                </strong>
                <span>
                  {new Date(booking.start)
                    .toLocaleDateString("pt-BR", {
                      month: "short",
                      timeZone: "America/Sao_Paulo",
                    })
                    .replace(".", "")}
                </span>
              </div>
              <div className="booking-content">
                <div className="booking-title">
                  <h3>{booking.serviceTitle}</h3>
                  <span className={`status ${booking.status}`}>
                    {statusLabels[booking.status]}
                  </span>
                </div>
                <p>{booking.professionalName}</p>
                <div className="booking-details">
                  <span>
                    <Clock3 size={15} />
                    {formatTime(booking.start)} – {formatTime(booking.end)}
                  </span>
                  <span>
                    <MapPin size={15} />
                    {booking.neighborhood}
                  </span>
                  <strong>{money(booking.price)}</strong>
                </div>
                <details>
                  <summary>Detalhes do atendimento</summary>
                  <p>{booking.address}</p>
                  {booking.notes && <p>{booking.notes}</p>}
                  <p className="small muted">
                    Pagamento direto com o profissional. Código:{" "}
                    {booking.id.slice(0, 8)}
                  </p>
                </details>
                {booking.rating && (
                  <p className="rating">
                    <Star size={14} fill="currentColor" /> Sua avaliação:{" "}
                    {booking.rating}/5 {booking.review && `· ${booking.review}`}
                  </p>
                )}
              </div>
              <div className="booking-actions">
                {booking.status === "confirmed" && !professional && (
                  <button
                    className="text-button danger"
                    disabled={pending}
                    onClick={() => {
                      setTarget(booking);
                      setIntent("cancel");
                      setMessage("");
                    }}
                  >
                    Cancelar
                  </button>
                )}
                {professional && booking.status === "confirmed" && (
                  <button
                    className="button primary small-button"
                    disabled={pending}
                    onClick={() => change(booking, "in_progress")}
                  >
                    Iniciar
                  </button>
                )}
                {professional && booking.status === "in_progress" && (
                  <button
                    className="button primary small-button"
                    disabled={pending}
                    onClick={() => change(booking, "completed")}
                  >
                    Concluir
                  </button>
                )}
                {!professional &&
                  booking.status === "completed" &&
                  !booking.rating && (
                    <button
                      className="button outline small-button"
                      onClick={() => {
                        setTarget(booking);
                        setIntent("review");
                        setMessage("");
                      }}
                    >
                      Avaliar <Star size={15} />
                    </button>
                  )}
              </div>
            </article>
          ))}
        </div>
      )}
      {target && (
        <Dialog
          title={
            intent === "cancel"
              ? "Cancelar este agendamento?"
              : "Como foi o atendimento?"
          }
          onClose={() => setTarget(null)}
        >
          <div className="dialog-body stack">
            <p>
              {target.professionalName} · {formatDay(target.start)}, às{" "}
              {formatTime(target.start)}
            </p>
            {intent === "cancel" ? (
              <>
                <p className="muted">
                  O horário será liberado para outras pessoas. Você poderá fazer
                  um novo agendamento quando quiser.
                </p>
                <button
                  className="button destructive"
                  disabled={pending}
                  onClick={() => change(target, "cancelled")}
                >
                  {pending ? "Cancelando…" : "Sim, cancelar agendamento"}
                </button>
                <button className="text-button" onClick={() => setTarget(null)}>
                  Manter agendamento
                </button>
              </>
            ) : (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  const review = String(
                    new FormData(e.currentTarget).get("review") || "",
                  );
                  startTransition(async () => {
                    try {
                      const result = await reviewBooking(
                        target.id,
                        rating,
                        review,
                      );
                      if (!result.ok) {
                        setMessage(result.message);
                        return;
                      }
                      setTarget(null);
                      setMessage("Obrigado! Sua avaliação foi registrada.");
                      onRefresh();
                    } catch {
                      setMessage("Não foi possível salvar a avaliação.");
                    }
                  });
                }}
              >
                <div
                  className="review-stars"
                  role="group"
                  aria-label="Nota do atendimento"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      type="button"
                      key={n}
                      aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
                      aria-pressed={n === rating}
                      onClick={() => setRating(n)}
                    >
                      <Star
                        size={34}
                        fill={n <= rating ? "currentColor" : "none"}
                      />
                    </button>
                  ))}
                </div>
                <label>
                  Conte sua experiência{" "}
                  <span className="muted">(opcional)</span>
                  <textarea
                    name="review"
                    maxLength={1000}
                    rows={3}
                    placeholder="O que você achou do serviço?"
                  />
                </label>
                <button className="button primary" disabled={pending}>
                  Enviar avaliação <Check size={18} />
                </button>
              </form>
            )}
            {message && (
              <p role="alert" className="form-message">
                {message}
              </p>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}
