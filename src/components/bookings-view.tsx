"use client";
import { useRef, useState, useTransition } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Navigation,
  Star,
} from "lucide-react";
import { formatDay, formatTime, money } from "@/modules/availability/engine";
import {
  changeBookingStatus,
  confirmBooking,
  reviewBooking,
} from "@/modules/bookings/actions";
import type { Booking, BookingStatus } from "@/modules/marketplace/types";
import { Dialog } from "./dialog";
import { StatusMessage, type StatusTone } from "./status-message";

const statusLabels: Record<BookingStatus, string> = {
  pending: "Aguardando confirmação",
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
  onReschedule,
}: {
  bookings: Booking[];
  professional?: boolean;
  onExplore: () => void;
  onRefresh: () => void;
  onReschedule?: (booking: Booking) => void;
}) {
  const [tab, setTab] = useState<"upcoming" | "history">("upcoming");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [target, setTarget] = useState<Booking | null>(null);
  const [intent, setIntent] = useState<"cancel" | "review">("cancel");
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<StatusTone>("success");
  const [pending, startTransition] = useTransition();
  const shown = bookings
    .filter((b) =>
      tab === "upcoming"
        ? ["pending", "confirmed", "in_progress"].includes(b.status)
        : ["completed", "cancelled"].includes(b.status),
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  function setFeedback(nextMessage: string, tone: StatusTone) {
    setMessage(nextMessage);
    setMessageTone(tone);
  }

  function change(booking: Booking, status: BookingStatus) {
    startTransition(async () => {
      try {
        const result = await changeBookingStatus(booking.id, status);
        if (!result.ok) {
          setFeedback(result.message, "error");
          return;
        }
        setTarget(null);
        setFeedback(
          status === "cancelled"
            ? "Agendamento cancelado. O horário foi liberado."
            : "Status atualizado.",
          "success",
        );
        onRefresh();
      } catch {
        setFeedback("Não foi possível atualizar. Tente novamente.", "error");
      }
    });
  }

  function moveTab(event: React.KeyboardEvent<HTMLButtonElement>) {
    const tabs: Array<"upcoming" | "history"> = ["upcoming", "history"];
    const currentIndex = tabs.indexOf(tab);
    const nextIndex =
      event.key === "ArrowRight"
        ? (currentIndex + 1) % tabs.length
        : event.key === "ArrowLeft"
          ? (currentIndex - 1 + tabs.length) % tabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? tabs.length - 1
              : -1;
    if (nextIndex === -1) return;
    event.preventDefault();
    setTab(tabs[nextIndex]);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div className="">
      <div
        className="mb-6 flex gap-5 border-b border-line"
        aria-label="Filtrar agendamentos"
        role="tablist"
      >
        <button
          className={`border-b-2 px-1 py-3 text-sm font-bold ${tab === "upcoming" ? "border-coral text-coral-dark" : "border-transparent text-muted"}`}
          onClick={() => setTab("upcoming")}
          onKeyDown={moveTab}
          aria-controls="bookings-tabpanel"
          aria-selected={tab === "upcoming"}
          id="bookings-tab-upcoming"
          ref={(element) => {
            tabRefs.current[0] = element;
          }}
          role="tab"
          tabIndex={tab === "upcoming" ? 0 : -1}
        >
          Próximos atendimentos{" "}
          <span>
            {
              bookings.filter((b) =>
                ["pending", "confirmed", "in_progress"].includes(b.status),
              ).length
            }
          </span>
        </button>
        <button
          className={`border-b-2 px-1 py-3 text-sm font-bold ${tab === "history" ? "border-coral text-coral-dark" : "border-transparent text-muted"}`}
          onClick={() => setTab("history")}
          onKeyDown={moveTab}
          aria-controls="bookings-tabpanel"
          aria-selected={tab === "history"}
          id="bookings-tab-history"
          ref={(element) => {
            tabRefs.current[1] = element;
          }}
          role="tab"
          tabIndex={tab === "history" ? 0 : -1}
        >
          Histórico
        </button>
      </div>
      <div
        aria-labelledby={`bookings-tab-${tab}`}
        id="bookings-tabpanel"
        role="tabpanel"
        tabIndex={0}
      >
        {message && <StatusMessage message={message} tone={messageTone} />}
        {!shown.length ? (
          <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-[#c9cec8] bg-white/45 p-10 text-center">
            <div className="grid size-14 place-items-center rounded-full bg-mint text-forest">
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
              <button
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
                onClick={onExplore}
              >
                Encontrar um profissional <ArrowRight size={17} />
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4">
            {shown.map((booking) => (
              <article
                className="grid gap-4 rounded-xl border border-line bg-paper p-5 shadow-soft md:grid-cols-[64px_1fr_auto]"
                key={booking.id}
              >
                <div className="grid size-16 place-content-center rounded-xl bg-mint text-center text-forest">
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
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <h3>{booking.serviceTitle}</h3>
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-bold ${booking.status === "pending" ? "bg-[#fff4d6] text-[#8a6510]" : booking.status === "confirmed" ? "bg-[#e6f0e9] text-[#3e6559]" : booking.status === "in_progress" ? "bg-[#fff4d6] text-[#8a6510]" : booking.status === "completed" ? "bg-[#e7effa] text-[#315987]" : "bg-[#f9e5df] text-[#7d3e32]"}`}
                    >
                      {statusLabels[booking.status]}
                    </span>
                  </div>
                  <p>{booking.professionalName}</p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 size={15} />
                      {formatTime(booking.start)} – {formatTime(booking.end)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={15} />
                      {booking.neighborhood}
                    </span>
                    <strong>{money(booking.price)}</strong>
                  </div>
                  <details>
                    <summary>Detalhes do atendimento</summary>
                    <p>{booking.address}</p>
                    {professional &&
                      booking.locationLatitude !== undefined &&
                      booking.locationLongitude !== undefined && (
                        <a
                          className="mt-2 inline-flex items-center gap-1.5 font-bold text-forest transition hover:text-coral-dark"
                          href={`https://www.google.com/maps/search/?api=1&query=${booking.locationLatitude},${booking.locationLongitude}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Navigation size={15} />
                          Abrir localização escolhida no mapa
                        </a>
                      )}
                    {booking.notes && (
                      <p>
                        <strong>Ponto de referência:</strong> {booking.notes}
                      </p>
                    )}
                    <p className="flex items-center gap-1.5 text-[.79rem] text-muted">
                      Pagamento direto com o profissional. Código:{" "}
                      {booking.id.slice(0, 8)}
                    </p>
                  </details>
                  {booking.rating && (
                    <p className="inline-flex items-center gap-1 text-[#b68117]">
                      <Star size={14} fill="currentColor" /> Sua avaliação:{" "}
                      {booking.rating}/5{" "}
                      {booking.review && `· ${booking.review}`}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 md:flex-col">
                  {["pending", "confirmed"].includes(booking.status) &&
                    !professional && (
                      <>
                        <button
                          className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
                          disabled={pending}
                          onClick={() => onReschedule?.(booking)}
                        >
                          Reagendar
                        </button>
                        <button
                          className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark text-coral-dark"
                          disabled={pending}
                          onClick={() => {
                            setTarget(booking);
                            setIntent("cancel");
                            setMessage("");
                          }}
                        >
                          Cancelar
                        </button>
                      </>
                    )}
                  {professional && booking.status === "pending" && (
                    <button
                      className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-coral px-3 py-1.5 text-sm font-bold text-white transition hover:bg-coral-dark disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={pending}
                      onClick={() => {
                        startTransition(async () => {
                          try {
                            const result = await confirmBooking(booking.id);
                            setFeedback(
                              result.message,
                              result.ok ? "success" : "error",
                            );
                            if (result.ok) onRefresh();
                          } catch {
                            setFeedback(
                              "Não foi possível confirmar. Tente novamente.",
                              "error",
                            );
                          }
                        });
                      }}
                    >
                      Confirmar
                    </button>
                  )}
                  {professional && booking.status === "confirmed" && (
                    <button
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark min-h-9 px-3 py-1.5 text-sm"
                      disabled={pending}
                      onClick={() => change(booking, "in_progress")}
                    >
                      Iniciar
                    </button>
                  )}
                  {professional && booking.status === "in_progress" && (
                    <button
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark min-h-9 px-3 py-1.5 text-sm"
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
                        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 border border-forest-3 bg-transparent text-forest hover:bg-mint min-h-9 px-3 py-1.5 text-sm"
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
      </div>
      {target && (
        <Dialog
          title={
            intent === "cancel"
              ? "Cancelar este agendamento?"
              : "Como foi o atendimento?"
          }
          onClose={() => setTarget(null)}
        >
          <div className="grid gap-4.5 p-5 md:p-6 grid gap-4.5">
            <p>
              {target.professionalName} · {formatDay(target.start)}, às{" "}
              {formatTime(target.start)}
            </p>
            {intent === "cancel" ? (
              <>
                <p className="text-muted">
                  O horário será liberado para outras pessoas. Você poderá fazer
                  um novo agendamento quando quiser.
                </p>
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral-dark text-white hover:bg-[#b64d34]"
                  disabled={pending}
                  onClick={() => change(target, "cancelled")}
                >
                  {pending ? "Cancelando…" : "Sim, cancelar agendamento"}
                </button>
                <button
                  className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
                  onClick={() => setTarget(null)}
                >
                  Manter agendamento
                </button>
              </>
            ) : (
              <form
                className="grid gap-4.5"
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
                        setFeedback(result.message, "error");
                        return;
                      }
                      setTarget(null);
                      setFeedback(
                        "Obrigado! Sua avaliação foi registrada.",
                        "success",
                      );
                      onRefresh();
                    } catch {
                      setFeedback(
                        "Não foi possível salvar a avaliação.",
                        "error",
                      );
                    }
                  });
                }}
              >
                <div
                  className="flex gap-1"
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
                <label className="grid gap-1.5 text-sm font-bold text-forest">
                  Conte sua experiência{" "}
                  <span className="text-muted">(opcional)</span>
                  <textarea
                    className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                    name="review"
                    maxLength={1000}
                    rows={3}
                    placeholder="O que você achou do serviço?"
                  />
                </label>
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
                  disabled={pending}
                >
                  Enviar avaliação <Check size={18} />
                </button>
              </form>
            )}
            {message && <StatusMessage message={message} tone={messageTone} />}
          </div>
        </Dialog>
      )}
    </div>
  );
}
