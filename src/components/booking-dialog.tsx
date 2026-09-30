"use client";
import Image from "next/image";
import { useCallback, useState, useTransition } from "react";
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
import type { PendingBookingIntent } from "@/modules/bookings/pending-intent";
import { useCurrentTime } from "@/modules/availability/use-current-time";
import {
  createBooking,
  rescheduleBooking,
  saveCustomerAddress,
} from "@/modules/bookings/actions";
import type {
  BusyInterval,
  CustomerAddress,
  Professional,
  Schedule,
  Viewer,
} from "@/modules/marketplace/types";
import { Dialog } from "./dialog";
import { AddressMap, type AddressSelection } from "./address-map";
import { StatusMessage } from "./status-message";

export function BookingDialog({
  professional: pro,
  initialDay,
  initialSlot,
  neighborhood,
  neighborhoods,
  schedules,
  busy,
  viewer,
  savedAddresses = [],
  rescheduleBookingId,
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
  savedAddresses?: CustomerAddress[];
  rescheduleBookingId?: string;
  onClose: () => void;
  onBooked: () => void;
  onAuth: (intent: PendingBookingIntent) => void;
}) {
  const [day, setDay] = useState(initialDay);
  const [selectedSlot, setSelectedSlot] = useState(initialSlot || "");
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [requestId] = useState(() => crypto.randomUUID());
  const [confirmed, setConfirmed] = useState(false);
  const [selectedNeighborhood, setSelectedNeighborhood] = useState("");
  const [address, setAddress] = useState("");
  const [location, setLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [savedAddress, setSavedAddress] = useState<CustomerAddress | null>(
    null,
  );
  const [saveAddress, setSaveAddress] = useState(false);
  const now = useCurrentTime();
  const slots = availableSlots(pro, day, schedules, busy, now);
  const isDailyService = pro.duration === 480;
  const slot = isDailyService ? slots[0] || "" : selectedSlot;

  const handleAddressSelect = useCallback(
    (selection: AddressSelection | null) => {
      setAddress(selection?.address || "");
      setLocation(
        selection?.latitude !== undefined && selection.longitude !== undefined
          ? { latitude: selection.latitude, longitude: selection.longitude }
          : null,
      );
      setSelectedNeighborhood(
        selection && pro.neighborhoods.includes(selection.region)
          ? selection.region
          : "",
      );
    },
    [pro.neighborhoods],
  );

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!availableSlots(pro, day, schedules, busy).includes(slot)) {
      setError("Esse horário não está mais disponível. Escolha outro horário.");
      return;
    }
    if (!viewer) {
      onAuth({
        serviceId: pro.id,
        day,
        slot,
        ...(rescheduleBookingId ? { rescheduleBookingId } : {}),
      });
      return;
    }
    const form = new FormData(event.currentTarget);
    const parsed = bookingInput.safeParse({
      serviceId: pro.id,
      start: slot,
      neighborhood: selectedNeighborhood,
      customerName: form.get("customerName"),
      customerPhone: form.get("customerPhone"),
      address,
      notes: form.get("notes"),
      requestId,
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        const result = rescheduleBookingId
          ? await rescheduleBooking(rescheduleBookingId, parsed.data)
          : await createBooking(parsed.data);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        if (saveAddress) {
          const saved = await saveCustomerAddress({
            label: form.get("addressLabel"),
            address,
            neighborhood: selectedNeighborhood,
            latitude: location?.latitude ?? null,
            longitude: location?.longitude ?? null,
            notes: form.get("notes"),
          });
          if (!saved.ok) {
            setError(`${saved.message} O agendamento foi enviado mesmo assim.`);
          }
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
          ? rescheduleBookingId
            ? "Reagendamento enviado!"
            : "Solicitação enviada!"
          : step === 1
            ? isDailyService
              ? "Escolha o melhor dia"
              : "Encontre seu melhor horário"
            : "Só falta confirmar"
      }
      onClose={onClose}
      wide
    >
      {confirmed ? (
        <div className="grid justify-items-center gap-5 p-5 text-center sm:p-6">
          <div className="grid size-17 place-items-center rounded-full bg-mint text-forest">
            <Check size={32} />
          </div>
          <h3 className="font-display text-xl font-extrabold leading-snug text-forest">
            {rescheduleBookingId
              ? "Aguardando a confirmação do novo horário."
              : "Aguardando a confirmação."}
          </h3>
          <p>
            {pro.name} · {pro.title}
          </p>
          <div className="grid gap-2 rounded-xl bg-cream p-4 text-left text-sm">
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={18} />
              {formatDay(slot)}
              {!isDailyService && `, às ${formatTime(slot)}`}
            </span>
            <span className="inline-flex items-center gap-2">
              <MapPin size={18} />
              {selectedNeighborhood}, Brasília–DF
            </span>
          </div>
          <p className="max-w-lg text-base leading-relaxed text-copy">
            O horário fica reservado por até 30 minutos. Você receberá um e-mail
            quando o profissional confirmar.
          </p>
          {error && <StatusMessage message={error} tone="info" />}
          <button className="ui-button ui-button-primary" onClick={onBooked}>
            Ver meus agendamentos <ArrowRight size={18} />
          </button>
        </div>
      ) : (
        <>
          <ol
            aria-label="Etapas do agendamento"
            className="grid grid-cols-2 gap-3 border-b border-line bg-cream px-5 py-4 text-sm sm:px-6"
          >
            {["Dia e horário", "Endereço e confirmação"].map((label, index) => (
              <li
                key={label}
                aria-current={step === index + 1 ? "step" : undefined}
                className={`flex items-center gap-2 ${step === index + 1 ? "font-bold text-forest" : "text-copy"}`}
              >
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${step >= index + 1 ? "bg-forest text-white" : "bg-cream-2 text-copy"}`}
                >
                  {index + 1}
                </span>
                <span>
                  {isDailyService && index === 0 ? "Escolha do dia" : label}
                </span>
              </li>
            ))}
          </ol>
          <div className="flex items-start gap-3 border-b border-line px-5 py-5 sm:px-6">
            <div className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-mint font-display text-lg font-extrabold text-forest">
              {pro.avatarUrl ? (
                <Image
                  src={pro.avatarUrl}
                  alt={`Foto de ${pro.name}`}
                  fill
                  sizes="56px"
                  className="object-cover"
                />
              ) : (
                pro.initials
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-lg font-extrabold leading-snug text-forest">
                {pro.name}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-copy">
                {pro.title}
              </p>
              <span className="mt-2 inline-flex items-center gap-1 text-sm text-copy">
                <Star
                  size={14}
                  className="text-warning-text"
                  fill={pro.reviewCount ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                {pro.reviewCount
                  ? `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(pro.rating)} · ${pro.reviewCount} ${pro.reviewCount === 1 ? "avaliação" : "avaliações"}`
                  : "Novo no Chamaí"}
              </span>
            </div>
          </div>
          <div className="grid gap-5 p-5 sm:p-6">
            {step === 1 ? (
              <>
                <p className="text-base leading-relaxed text-copy wrap-break-word">
                  {pro.bio}
                </p>
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-cream p-4 text-sm">
                  <span className="inline-flex items-center gap-2">
                    <Clock3 size={17} />
                    {isDailyService
                      ? "Atendimento por dia"
                      : `${durationLabel(pro.duration)} de serviço`}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <MapPin size={17} />
                    {neighborhood === "all" ? "RA a confirmar" : neighborhood}
                  </span>
                  <strong className="ml-auto font-display text-2xl font-extrabold text-forest">
                    {money(pro.price)}
                  </strong>
                </div>
                <label className="ui-label">
                  Escolha o dia
                  <input
                    className="ui-field"
                    type="date"
                    value={day}
                    min={localDate()}
                    max={addDays(localDate(), 60)}
                    onChange={(e) => {
                      setDay(e.target.value);
                      setSelectedSlot("");
                    }}
                  />
                </label>
                {isDailyService ? (
                  <p className="rounded-lg bg-cream p-3 text-sm text-muted">
                    Este serviço ocupa o dia de trabalho. Escolha uma data
                    disponível para continuar.
                  </p>
                ) : (
                  <div>
                    <p className="mb-2 text-sm font-bold">
                      Horários disponíveis
                    </p>
                    <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {slots.map((s) => (
                        <button
                          key={s}
                          className="ui-choice"
                          aria-pressed={slot === s}
                          onClick={() => {
                            setSelectedSlot(s);
                            setError("");
                          }}
                        >
                          {formatTime(s)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {!slots.length && (
                  <p className="rounded-lg bg-cream-2 p-3 text-sm text-muted">
                    {isDailyService
                      ? "Este dia não está disponível. Experimente outra data."
                      : "Sem horários neste dia. Experimente outra data."}
                  </p>
                )}
                <p className="flex items-start gap-2 text-sm leading-relaxed text-copy">
                  <ShieldCheck
                    className="mt-0.5 shrink-0"
                    size={16}
                    aria-hidden="true"
                  />{" "}
                  O horário fica reservado e aguarda a confirmação do
                  profissional por até 30 minutos.
                </p>
                {error && <StatusMessage message={error} tone="error" />}
                <button
                  className="ui-button ui-button-primary"
                  disabled={!slot || (!isDailyService && !slots.includes(slot))}
                  onClick={() => {
                    if (!viewer)
                      onAuth({
                        serviceId: pro.id,
                        day,
                        slot,
                        ...(rescheduleBookingId ? { rescheduleBookingId } : {}),
                      });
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
                    {formatDay(slot)}
                    {!isDailyService && `, às ${formatTime(slot)}`}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <Clock3 size={18} />
                    {isDailyService
                      ? "Atendimento de um dia"
                      : `${durationLabel(pro.duration)} · término às ${formatTime(
                          new Date(
                            Date.parse(slot) + pro.duration * 60_000,
                          ).toISOString(),
                        )}`}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <MapPin size={18} />
                    {selectedNeighborhood || "RA a confirmar"}, Brasília–DF
                  </span>
                </div>
                <div className="flex items-start gap-2 rounded-xl bg-mint p-4 text-sm leading-relaxed text-forest">
                  <ShieldCheck
                    className="mt-0.5 shrink-0"
                    size={18}
                    aria-hidden="true"
                  />
                  <p>
                    Seu endereço é usado para confirmar a região atendida e só
                    será compartilhado com o profissional se o pedido for
                    confirmado.
                  </p>
                </div>
                <label className="ui-label">
                  Seu nome completo
                  <input
                    className="ui-field"
                    name="customerName"
                    required
                    minLength={3}
                    maxLength={120}
                    defaultValue={viewer?.name || ""}
                    autoComplete="name"
                    placeholder="Como o profissional deve chamar você"
                  />
                </label>
                <label className="ui-label">
                  WhatsApp com DDD
                  <input
                    className="ui-field"
                    name="customerPhone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    minLength={10}
                    maxLength={15}
                    defaultValue={viewer?.phone || ""}
                    placeholder="(61) 99999-9999"
                  />
                  <span className="text-xs font-normal leading-relaxed text-muted">
                    O profissional receberá este contato para combinar o
                    atendimento.
                  </span>
                </label>
                <div className="ui-label">
                  <span>Endereço do atendimento</span>
                  {savedAddresses.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {savedAddresses.map((item) => (
                        <button
                          className="ui-choice"
                          aria-pressed={savedAddress?.id === item.id}
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSavedAddress(item);
                            handleAddressSelect({
                              address: item.address,
                              region: item.neighborhood,
                              latitude: item.latitude,
                              longitude: item.longitude,
                            });
                          }}
                        >
                          Usar {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <AddressMap
                    key={savedAddress?.id || "new-address"}
                    regions={neighborhoods}
                    servedRegions={pro.neighborhoods}
                    onAddressSelect={handleAddressSelect}
                    initialSelection={
                      savedAddress
                        ? {
                            address: savedAddress.address,
                            region: savedAddress.neighborhood,
                            latitude: savedAddress.latitude,
                            longitude: savedAddress.longitude,
                          }
                        : undefined
                    }
                  />
                </div>
                <label className="ui-label">
                  Ponto de referência{" "}
                  <span className="text-muted">(opcional)</span>
                  <textarea
                    className="ui-field"
                    name="notes"
                    rows={2}
                    maxLength={1000}
                    placeholder="Ex.: portão azul, ao lado da farmácia…"
                  />
                </label>
                <div className="grid gap-2 rounded-xl bg-cream p-4 text-sm text-forest">
                  <label className="flex items-center gap-2 font-bold">
                    <input
                      className="size-5 shrink-0 accent-forest"
                      type="checkbox"
                      checked={saveAddress}
                      onChange={(event) => setSaveAddress(event.target.checked)}
                    />
                    Salvar este endereço para a próxima vez
                  </label>
                  {saveAddress && (
                    <label className="grid gap-1.5 font-bold">
                      Nome do endereço
                      <input
                        className="ui-field"
                        name="addressLabel"
                        required={saveAddress}
                        minLength={2}
                        maxLength={40}
                        defaultValue={savedAddress?.label || "Casa"}
                      />
                    </label>
                  )}
                </div>
                <div className="flex flex-col gap-2 rounded-xl bg-forest p-4 text-white sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <div>
                    <strong>Valor informado pelo profissional</strong>
                    <p className="mt-1 text-sm font-normal leading-relaxed text-mint">
                      O Chamaí não processa pagamentos. Combine diretamente no
                      atendimento.
                    </p>
                  </div>
                  <strong className="shrink-0 font-display text-3xl font-extrabold">
                    {money(pro.price)}
                  </strong>
                </div>
                <p className="flex items-center gap-1.5 text-[.79rem] text-muted">
                  Sem cobrança online nesta versão. Você pode cancelar o pedido
                  antes do início do serviço.
                </p>
                {error && <StatusMessage message={error} tone="error" />}
                <button
                  className="ui-button ui-button-primary"
                  disabled={
                    pending ||
                    !address ||
                    !selectedNeighborhood ||
                    !slots.includes(slot)
                  }
                >
                  {pending ? "Confirmando…" : "Confirmar agendamento"}
                  <Check size={18} />
                </button>
                <button
                  className="ui-text-button"
                  type="button"
                  disabled={pending}
                  onClick={() => setStep(1)}
                >
                  <ArrowLeft size={16} />
                  {isDailyService ? "Alterar dia" : "Alterar horário"}
                </button>
              </form>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
