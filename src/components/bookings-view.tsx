"use client";
import { useRef, useState, useTransition } from "react";
import { useCurrentTime } from "@/modules/availability/use-current-time";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  MapPin,
  MessageCircle,
  Navigation,
  Star,
} from "lucide-react";
import { formatDay, formatTime, money } from "@/modules/availability/engine";
import {
  bookingIsUpcoming,
  sortBookingsByStart,
} from "@/modules/bookings/presentation";
import { formatBrazilianPhone, whatsappUrl } from "@/lib/phone";
import {
  changeBookingStatus,
  cancelBooking,
  confirmBooking,
  reviewBooking,
} from "@/modules/bookings/actions";
import type { Booking, BookingStatus } from "@/modules/marketplace/types";
import { Dialog } from "./dialog";
import { StatusMessage, type StatusTone } from "./status-message";
import { EmptyState } from "./empty-state";
import { StatusBadge, type StatusBadgeTone } from "./status-badge";

const statusLabels: Record<BookingStatus, string> = {
  pending: "Aguardando confirmação",
  confirmed: "Confirmado",
  in_progress: "Em andamento",
  completed: "Concluído",
  cancelled: "Cancelado",
};

const statusTones: Record<BookingStatus, StatusBadgeTone> = {
  pending: "warning",
  confirmed: "success",
  in_progress: "warning",
  completed: "info",
  cancelled: "error",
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
  const now = useCurrentTime();
  const nowTimestamp = now?.getTime() ?? 0;
  const [tab, setTab] = useState<"upcoming" | "history">("upcoming");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [target, setTarget] = useState<Booking | null>(null);
  const [intent, setIntent] = useState<"cancel" | "review">("cancel");
  const [rating, setRating] = useState(5);
  const [cancellationReason, setCancellationReason] = useState("");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<StatusTone>("success");
  const [pending, startTransition] = useTransition();
  const shown = sortBookingsByStart(
    bookings.filter((booking) =>
      tab === "upcoming"
        ? bookingIsUpcoming(booking, nowTimestamp)
        : ["completed", "cancelled"].includes(booking.status) ||
          (booking.status !== "in_progress" &&
            Date.parse(booking.start) < nowTimestamp),
    ),
  );

  function setFeedback(nextMessage: string, tone: StatusTone) {
    setMessage(nextMessage);
    setMessageTone(tone);
  }

  function change(booking: Booking, status: BookingStatus) {
    startTransition(async () => {
      try {
        const result =
          status === "cancelled"
            ? await cancelBooking(booking.id, cancellationReason)
            : await changeBookingStatus(booking.id, status);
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
    <div className="min-w-0">
      <div
        className="mb-6 flex w-fit max-w-full gap-1 rounded-2xl border border-line bg-cream-2 p-1"
        aria-label="Filtrar agendamentos"
        role="tablist"
      >
        <button
          className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold sm:px-4 ${tab === "upcoming" ? "bg-paper text-forest shadow-soft" : "text-copy hover:bg-paper/60"}`}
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
          Próximos<span className="hidden sm:inline"> atendimentos</span>
          <span className="grid min-w-6 place-items-center rounded-full bg-mint px-1.5 py-0.5 text-xs text-forest">
            {
              bookings.filter((booking) =>
                bookingIsUpcoming(booking, nowTimestamp),
              ).length
            }
          </span>
        </button>
        <button
          className={`inline-flex min-h-12 items-center justify-center rounded-xl px-4 py-2 text-sm font-bold ${tab === "history" ? "bg-paper text-forest shadow-soft" : "text-copy hover:bg-paper/60"}`}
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
        className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-3"
        aria-labelledby={`bookings-tab-${tab}`}
        id="bookings-tabpanel"
        role="tabpanel"
        tabIndex={0}
      >
        {message && <StatusMessage message={message} tone={messageTone} />}
        {!shown.length ? (
          <EmptyState
            icon={CalendarDays}
            title={
              tab === "upcoming"
                ? "Nenhum atendimento agendado"
                : "Seu histórico começa aqui"
            }
            description={
              professional
                ? "Os pedidos dos clientes aparecerão aqui. Mantenha seus serviços e horários disponíveis para receber agendamentos."
                : tab === "upcoming"
                  ? "Encontre um profissional e escolha o melhor horário para cuidar da sua casa."
                  : "Seus atendimentos concluídos e cancelados aparecerão aqui."
            }
          >
            {!professional && (
              <button
                className="ui-button ui-button-primary"
                onClick={onExplore}
              >
                Encontrar um profissional <ArrowRight size={17} />
              </button>
            )}
          </EmptyState>
        ) : (
          <div className="grid gap-4">
            {shown.map((booking) => (
              <article
                className="grid min-w-0 gap-4 rounded-2xl border border-line bg-paper p-5 sm:p-6 md:grid-cols-[64px_1fr] xl:grid-cols-[64px_1fr_auto]"
                key={booking.id}
              >
                <time
                  dateTime={booking.start}
                  aria-label={formatDay(booking.start)}
                  className="grid size-16 place-content-center rounded-2xl bg-mint text-center text-forest"
                >
                  <strong className="font-display text-2xl font-extrabold leading-tight">
                    {new Date(booking.start).toLocaleDateString("pt-BR", {
                      day: "2-digit",
                      timeZone: "America/Sao_Paulo",
                    })}
                  </strong>
                  <span className="text-xs font-bold">
                    {new Date(booking.start)
                      .toLocaleDateString("pt-BR", {
                        month: "short",
                        timeZone: "America/Sao_Paulo",
                      })
                      .replace(".", "")}
                  </span>
                </time>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-extrabold leading-snug text-forest sm:text-xl">
                      {booking.serviceTitle}
                    </h3>
                    <StatusBadge tone={statusTones[booking.status]}>
                      {statusLabels[booking.status]}
                    </StatusBadge>
                  </div>
                  <p className="mt-1 text-sm text-copy">
                    {professional
                      ? booking.customerName || "Cliente"
                      : booking.professionalName}
                  </p>
                  {professional && booking.customerPhone && (
                    <a
                      className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg font-bold text-forest transition hover:text-coral-dark"
                      href={whatsappUrl(booking.customerPhone)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle size={16} aria-hidden="true" />
                      WhatsApp: {formatBrazilianPhone(booking.customerPhone)}
                    </a>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-copy">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 size={15} />
                      {formatTime(booking.start)} – {formatTime(booking.end)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={15} />
                      {booking.neighborhood}
                    </span>
                    <strong className="font-display text-lg font-extrabold text-forest">
                      {money(booking.price)}
                    </strong>
                  </div>
                  <details className="group mt-3 border-t border-line text-sm text-copy">
                    <summary className="flex min-h-11 items-center rounded-lg py-2 font-bold text-forest">
                      Detalhes do atendimento
                      <ChevronDown
                        size={16}
                        aria-hidden="true"
                        className="ml-auto group-open:rotate-180"
                      />
                    </summary>
                    <p className="wrap-break-word pb-2 leading-relaxed">
                      {booking.address}
                    </p>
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
                  {booking.cancellationReason && (
                    <p className="mt-3 text-sm text-copy">
                      <strong>Motivo do cancelamento:</strong>{" "}
                      {booking.cancellationReason}
                    </p>
                  )}
                  {booking.rating && (
                    <p className="inline-flex items-center gap-1 text-warning-text">
                      <Star size={14} fill="currentColor" /> Sua avaliação:{" "}
                      {booking.rating}/5{" "}
                      {booking.review && `· ${booking.review}`}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 md:col-start-2 xl:col-start-auto xl:flex-col xl:items-stretch xl:border-t-0 xl:pt-0">
                  {["pending", "confirmed"].includes(booking.status) &&
                    !professional && (
                      <>
                        <button
                          className="ui-button ui-button-secondary min-h-11 px-3 py-2"
                          disabled={pending}
                          onClick={() => onReschedule?.(booking)}
                        >
                          Reagendar
                        </button>
                        <button
                          className="ui-text-button text-action"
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
                  {professional &&
                    ["pending", "confirmed"].includes(booking.status) &&
                    now &&
                    Date.parse(booking.start) > now.getTime() && (
                      <button
                        className="ui-text-button text-action"
                        disabled={pending}
                        onClick={() => {
                          setTarget(booking);
                          setIntent("cancel");
                          setCancellationReason("");
                          setMessage("");
                        }}
                      >
                        {booking.status === "pending"
                          ? "Recusar pedido"
                          : "Cancelar atendimento"}
                      </button>
                    )}
                  {professional && booking.status === "pending" && (
                    <button
                      className="ui-button ui-button-primary min-h-11 px-3 py-2"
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
                      className="ui-button ui-button-primary min-h-11 px-3 py-2"
                      disabled={pending}
                      onClick={() => change(booking, "in_progress")}
                    >
                      Iniciar
                    </button>
                  )}
                  {professional && booking.status === "in_progress" && (
                    <button
                      className="ui-button ui-button-primary min-h-11 px-3 py-2"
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
                        className="ui-button ui-button-secondary min-h-11 px-3 py-2"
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
              ? professional && target.status === "pending"
                ? "Recusar este pedido?"
                : "Cancelar este agendamento?"
              : "Como foi o atendimento?"
          }
          onClose={() => setTarget(null)}
          closeDisabled={pending}
        >
          <div className="grid gap-5 p-5 sm:p-6">
            {message && messageTone === "error" && (
              <StatusMessage message={message} tone="error" />
            )}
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
                <label className="ui-label">
                  Motivo {professional ? "(obrigatório)" : "(opcional)"}
                  <textarea
                    className="ui-field"
                    value={cancellationReason}
                    onChange={(event) =>
                      setCancellationReason(event.target.value)
                    }
                    maxLength={500}
                    minLength={professional ? 5 : undefined}
                    required={professional}
                    rows={3}
                  />
                </label>
                <button
                  className="ui-button ui-button-danger"
                  disabled={
                    pending ||
                    (professional && cancellationReason.trim().length < 5)
                  }
                  onClick={() => change(target, "cancelled")}
                >
                  {pending
                    ? "Cancelando…"
                    : professional && target.status === "pending"
                      ? "Sim, recusar pedido"
                      : "Sim, cancelar agendamento"}
                </button>
                <button
                  className="ui-button ui-button-secondary"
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
                  className="flex flex-wrap gap-1 text-warning-text"
                  role="group"
                  aria-label="Nota do atendimento"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      className="grid size-12 place-items-center rounded-xl hover:bg-warning-bg"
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
                <label className="ui-label">
                  Conte sua experiência{" "}
                  <span className="text-muted">(opcional)</span>
                  <textarea
                    className="ui-field"
                    name="review"
                    maxLength={1000}
                    rows={3}
                    placeholder="O que você achou do serviço?"
                  />
                </label>
                <button
                  className="ui-button ui-button-primary"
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
