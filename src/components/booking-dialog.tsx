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
  neighborhoods,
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
  neighborhoods: string[];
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
  const [selectedNeighborhood, setSelectedNeighborhood] = useState(
    neighborhood === "all" ? "" : neighborhood,
  );
  const slots = availableSlots(pro, day, schedules, busy);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!viewer) {
      onAuth();
      return;
    }
    const form = new FormData(event.currentTarget);
    const parsed = bookingInput.safeParse({
      serviceId: pro.id,
      start: slot,
      neighborhood: selectedNeighborhood,
      customerName: form.get("customerName"),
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
        setError("Não foi possível concluir o agendamento. Tente novamente.");
      }
    });
  }

  return (
    <Dialog
      title={
        confirmed
          ? "Solicitação enviada!"
          : step === 1
            ? "Encontre seu melhor horário"
            : "Só falta confirmar"
      }
      onClose={onClose}
      wide
    >
      {confirmed ? (
        <div className="grid gap-4.5 p-5 md:p-6 justify-items-center text-center">
          <div className="grid size-17 place-items-center rounded-full bg-mint text-forest">
            <Check size={32} />
          </div>
          <h3>Aguardando a confirmação.</h3>
          <p>
            {pro.name} · {pro.title}
          </p>
          <div className="grid gap-2 rounded-xl bg-cream p-4 text-left text-sm">
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={18} />
              {formatDay(slot)}, às {formatTime(slot)}
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin size={18} />
              {selectedNeighborhood}, Brasília–DF
            </span>
          </div>
          <p className="text-muted">
            O horário já está reservado. Você receberá um e-mail quando o
            profissional confirmar.
          </p>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
            onClick={onBooked}
          >
            Ver meus agendamentos <ArrowRight size={18} />
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 border-b border-line px-5 py-4 md:px-6">
            <div className="grid size-12 shrink-0 place-items-center rounded-full bg-mint font-display font-extrabold text-forest">
              {pro.initials}
            </div>
            <div>
              <h3>{pro.name}</h3>
              <p>{pro.title}</p>
              <span className="inline-flex items-center gap-1 text-[#b68117]">
                <Star size={13} fill="currentColor" />
                {pro.reviewCount
                  ? `${pro.rating.toFixed(1)} · ${pro.reviewCount} avaliações`
                  : "Novo no Chamaí"}
              </span>
            </div>
          </div>
          <div className="grid gap-4.5 p-5 md:p-6 grid gap-4.5">
            {step === 1 ? (
              <>
                <p className="text-muted">{pro.bio}</p>
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-cream p-4 text-sm">
                  <span className="inline-flex items-center gap-2">
                    <Clock3 size={17} />
                    {durationLabel(pro.duration)} de serviço
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <MapPin size={17} />
                    {neighborhood === "all" ? "RA a confirmar" : neighborhood}
                  </span>
                  <strong>{money(pro.price)}</strong>
                </div>
                <label className="grid gap-1.5 text-sm font-bold text-forest">
                  Escolha o dia
                  <input
                    className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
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
                  <p className="mb-2 text-sm font-bold">Horários disponíveis</p>
                  <div className="mt-3 flex flex-wrap gap-2 ">
                    {slots.map((s) => (
                      <button
                        key={s}
                        className={`rounded-lg border border-line bg-paper px-3 py-2 text-sm font-bold text-forest transition hover:border-forest-3 hover:bg-mint ${slot === s ? "border-coral bg-[#fff6f2] ring-2 ring-coral/20" : ""}`}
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
                    <p className="rounded-lg bg-cream-2 p-3 text-sm text-muted">
                      Sem horários neste dia. Experimente outra data.
                    </p>
                  )}
                </div>
                <p className="flex items-center gap-1.5 text-[.79rem] text-muted">
                  <ShieldCheck size={14} /> O horário fica reservado e aguarda a
                  confirmação do profissional.
                </p>
                {error && (
                  <p
                    role="alert"
                    className="rounded-lg bg-[#f9e5df] p-3 text-sm text-[#7d3e32]"
                  >
                    {error}
                  </p>
                )}
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
                  disabled={!slot || !slots.includes(slot)}
                  onClick={() => {
                    if (!viewer) onAuth();
                    else setStep(2);
                  }}
                >
                  Continuar <ArrowRight size={18} />
                </button>
              </>
            ) : (
              <form className="grid gap-4.5" onSubmit={submit}>
                <div className="grid gap-2 rounded-xl bg-cream p-4 text-left text-sm">
                  <span className="inline-flex items-center gap-2">
                    <CalendarDays size={18} />
                    {formatDay(slot)}, às {formatTime(slot)}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <Clock3 size={18} />
                    {durationLabel(pro.duration)} · término às{" "}
                    {formatTime(
                      new Date(
                        Date.parse(slot) + pro.duration * 60_000,
                      ).toISOString(),
                    )}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <MapPin size={18} />
                    {selectedNeighborhood || "RA a confirmar"}, Brasília–DF
                  </span>
                </div>
                <label className="grid gap-1.5 text-sm font-bold text-forest">
                  Seu nome completo
                  <input
                    className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                    name="customerName"
                    required
                    minLength={3}
                    maxLength={120}
                    defaultValue={viewer?.name || ""}
                    autoComplete="name"
                    placeholder="Como o profissional deve chamar você"
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-bold text-forest">
                  Endereço do atendimento
                  <input
                    className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                    name="address"
                    required
                    minLength={8}
                    maxLength={300}
                    placeholder="Quadra, bloco, número e complemento"
                    autoComplete="street-address"
                    onChange={(event) => {
                      const normalized = event.target.value
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "")
                        .toLocaleLowerCase("pt-BR");
                      const match = neighborhoods.find((region) =>
                        normalized.includes(
                          region
                            .normalize("NFD")
                            .replace(/[\u0300-\u036f]/g, "")
                            .toLocaleLowerCase("pt-BR"),
                        ),
                      );
                      if (match) setSelectedNeighborhood(match);
                    }}
                  />
                </label>
                <label className="grid gap-1.5 text-sm font-bold text-forest">
                  Região Administrativa
                  <select
                    className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                    value={selectedNeighborhood}
                    required
                    onChange={(event) =>
                      setSelectedNeighborhood(event.target.value)
                    }
                  >
                    <option value="">Confirme a RA do endereço</option>
                    {pro.neighborhoods.map((region) => (
                      <option key={region} value={region}>
                        {region}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs font-normal text-muted">
                    Ao incluir a RA no endereço, este campo é preenchido
                    automaticamente. Confirme antes de enviar.
                  </span>
                </label>
                <label className="grid gap-1.5 text-sm font-bold text-forest">
                  Algo que o profissional precisa saber?{" "}
                  <span className="text-muted">(opcional)</span>
                  <textarea
                    className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                    name="notes"
                    rows={3}
                    maxLength={1000}
                    placeholder="Ex.: tenho um cachorro em casa, acesso pela portaria…"
                  />
                </label>
                <div className="flex flex-col gap-2 rounded-xl bg-forest p-4 text-white sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <div>
                    <strong>Valor informado pelo profissional</strong>
                    <p>
                      O Chamaí não processa pagamentos. Combine diretamente no
                      atendimento.
                    </p>
                  </div>
                  <strong>{money(pro.price)}</strong>
                </div>
                <p className="flex items-center gap-1.5 text-[.79rem] text-muted">
                  Sem cobrança online nesta versão. Você pode cancelar o pedido
                  antes do início do serviço.
                </p>
                {error && (
                  <p
                    role="alert"
                    className="rounded-lg bg-[#f9e5df] p-3 text-sm text-[#7d3e32]"
                  >
                    {error}
                  </p>
                )}
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
                  disabled={pending}
                >
                  {pending ? "Confirmando…" : "Confirmar agendamento"}
                  <Check size={18} />
                </button>
                <button
                  className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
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
