"use client";
import { useState, useTransition } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  ShieldCheck,
  Star,
} from "lucide-react";
import {
  addDays,
  availableSlots,
  durationLabel,
  formatDay,
  formatTime,
  localDate,
  money,
} from "@/modules/availability/engine";
import { bookingInput } from "@/modules/bookings/validation";
import { createBooking } from "@/modules/bookings/actions";
import type {
  BusyInterval,
  Professional,
  Schedule,
  Viewer,
} from "@/modules/marketplace/types";
import { Dialog } from "./dialog";

export function BookingDialog({
  professional: pro,
  initialDay,
  initialSlot,
  neighborhood,
  schedules,
  busy,
  viewer,
  onClose,
  onBooked,
  onAuth,
}: {
  professional: Professional;
  initialDay: string;
  initialSlot?: string;
  neighborhood: string;
  schedules: Schedule[];
  busy: BusyInterval[];
  viewer: Viewer | null;
  onClose: () => void;
  onBooked: () => void;
  onAuth: () => void;
}) {
  const [day, setDay] = useState(initialDay);
  const [slot, setSlot] = useState(initialSlot || "");
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [requestId] = useState(() => crypto.randomUUID());
  const [confirmed, setConfirmed] = useState(false);
  const slots = availableSlots(pro, day, schedules, busy);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!viewer) {
      onAuth();
      return;
    }
    if (viewer.accountType === "professional") {
      setError("Agendamentos são feitos por uma conta de cliente separada.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const parsed = bookingInput.safeParse({
      serviceId: pro.id,
      start: slot,
      neighborhood,
      address: form.get("address"),
      notes: form.get("notes"),
      requestId,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        const result = await createBooking(parsed.data);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        setConfirmed(true);
      } catch {
        setError(
          "Não foi possível salvar. Confira sua conexão e o armazenamento do navegador.",
        );
      }
    });
  }

  return (
    <Dialog
      title={
        confirmed
          ? "Seu cuidado está agendado!"
          : step === 1
            ? "Encontre seu melhor horário"
            : "Só falta confirmar"
      }
      onClose={onClose}
      wide
    >
      {confirmed ? (
        <div className="dialog-body success-state">
          <div className="success-check">
            <Check size={32} />
          </div>
          <h3>Tudo combinado.</h3>
          <p>
            {pro.name} · {pro.title}
          </p>
          <div className="summary-box">
            <span>
              <CalendarDays size={18} />
              {formatDay(slot)}, às {formatTime(slot)}
            </span>
            <span>
              <MapPin size={18} />
              {neighborhood}, Brasília–DF
            </span>
          </div>
          <p className="muted">
            O atendimento já aparece na sua agenda e na agenda do profissional.
          </p>
          <button className="button primary" onClick={onBooked}>
            Ver meus agendamentos <ArrowRight size={18} />
          </button>
        </div>
      ) : (
        <>
          <div className="booking-pro">
            <div className="avatar">{pro.initials}</div>
            <div>
              <h3>{pro.name}</h3>
              <p>{pro.title}</p>
              <span className="rating">
                <Star size={13} fill="currentColor" />
                {pro.reviewCount
                  ? `${pro.rating.toFixed(1)} · ${pro.reviewCount} avaliações`
                  : "Novo no Chamaí"}
              </span>
            </div>
          </div>
          <div className="dialog-body stack">
            {step === 1 ? (
              <>
                <p className="muted">{pro.bio}</p>
                <div className="service-facts">
                  <span>
                    <Clock3 size={17} />
                    {durationLabel(pro.duration)} de serviço
                  </span>
                  <span>
                    <MapPin size={17} />
                    {neighborhood}
                  </span>
                  <strong>{money(pro.price)}</strong>
                </div>
                <label>
                  Escolha o dia
                  <input
                    type="date"
                    value={day}
                    min={localDate()}
                    max={addDays(localDate(), 60)}
                    onChange={(e) => {
                      setDay(e.target.value);
                      setSlot("");
                    }}
                  />
                </label>
                <div>
                  <p className="field-label">Horários disponíveis</p>
                  <div className="slots modal-slots">
                    {slots.map((s) => (
                      <button
                        key={s}
                        className={`slot ${slot === s ? "selected" : ""}`}
                        aria-pressed={slot === s}
                        onClick={() => {
                          setSlot(s);
                          setError("");
                        }}
                      >
                        {formatTime(s)}
                      </button>
                    ))}
                  </div>
                  {!slots.length && (
                    <p className="empty-inline">
                      Sem horários neste dia. Experimente outra data.
                    </p>
                  )}
                </div>
                <p className="small muted">
                  <ShieldCheck size={14} /> O horário é confirmado ao finalizar
                  o agendamento.
                </p>
                {error && (
                  <p role="alert" className="form-message">
                    {error}
                  </p>
                )}
                <button
                  className="button primary"
                  disabled={!slot || !slots.includes(slot)}
                  onClick={() => {
                    if (!viewer) onAuth();
                    else if (viewer.accountType === "professional")
                      setError(
                        "Agendamentos são feitos por uma conta de cliente separada.",
                      );
                    else setStep(2);
                  }}
                >
                  Continuar <ArrowRight size={18} />
                </button>
              </>
            ) : (
              <form className="stack" onSubmit={submit}>
                <div className="summary-box">
                  <span>
                    <CalendarDays size={18} />
                    {formatDay(slot)}, às {formatTime(slot)}
                  </span>
                  <span>
                    <Clock3 size={18} />
                    {durationLabel(pro.duration)} · término às{" "}
                    {formatTime(
                      new Date(
                        Date.parse(slot) + pro.duration * 60_000,
                      ).toISOString(),
                    )}
                  </span>
                  <span>
                    <MapPin size={18} />
                    {neighborhood}, Brasília–DF
                  </span>
                </div>
                <label>
                  Endereço do atendimento
                  <input
                    name="address"
                    required
                    minLength={8}
                    maxLength={300}
                    placeholder="Quadra, bloco, número e complemento"
                    autoComplete="street-address"
                  />
                </label>
                <label>
                  Algo que o profissional precisa saber?{" "}
                  <span className="muted">(opcional)</span>
                  <textarea
                    name="notes"
                    rows={3}
                    maxLength={1000}
                    placeholder="Ex.: tenho um cachorro em casa, acesso pela portaria…"
                  />
                </label>
                <div className="price-summary">
                  <div>
                    <strong>Valor informado pelo profissional</strong>
                    <p>
                      O Chamaí não processa pagamentos. Combine diretamente no
                      atendimento.
                    </p>
                  </div>
                  <strong>{money(pro.price)}</strong>
                </div>
                <p className="small muted">
                  Sem cobrança online nesta versão. Você pode cancelar pelo
                  aplicativo antes do início do serviço.
                </p>
                {error && (
                  <p role="alert" className="form-message">
                    {error}
                  </p>
                )}
                <button className="button primary" disabled={pending}>
                  {pending ? "Confirmando…" : "Confirmar agendamento"}
                  <Check size={18} />
                </button>
                <button
                  className="text-button"
                  type="button"
                  disabled={pending}
                  onClick={() => setStep(1)}
                >
                  <ArrowLeft size={16} /> Alterar horário
                </button>
              </form>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
