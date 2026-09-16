"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import {
  BarChart3,
  CalendarDays,
  Check,
  CircleCheckBig,
  Clock3,
  CreditCard,
  ImagePlus,
  MapPin,
  Pencil,
  Play,
  Plus,
  Star,
  Timer,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  addDays,
  atMinute,
  localDate,
  money,
} from "@/modules/availability/engine";
import {
  deleteProfessionalService,
  addProfessionalGalleryImage,
  deleteProfessionalGalleryImage,
  saveProfessionalProfile,
  saveProfessionalService,
  saveProfessionalAvatar,
  setDayBlock,
  setProfessionalServiceStatus,
  setSchedule,
} from "@/modules/bookings/actions";
import {
  durationMetric,
  professionalMetrics,
} from "@/modules/marketplace/metrics";
import type {
  Booking,
  BusyInterval,
  Professional,
  Schedule,
  ServiceGroup,
  ServiceType,
  Viewer,
} from "@/modules/marketplace/types";
import { BookingsView } from "./bookings-view";
import { ServiceSelect } from "./service-select";
import { createClient } from "@/lib/supabase/client";

type ProfessionalViewProps = {
  services: Professional[];
  bookings: Booking[];
  schedules: Schedule[];
  busy: BusyInterval[];
  neighborhoods: string[];
  serviceGroups: ServiceGroup[];
  viewer: Viewer | null;
  onAuth: () => void;
  onRefresh: () => void;
};

function formatPlanDate(value?: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(value));
}

type ScheduleDraft = {
  weekday: number;
  enabled: boolean;
  start: string;
  end: string;
};

function minuteToTime(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(
    minute % 60,
  ).padStart(2, "0")}`;
}

function timeToMinute(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function ServiceEditor({
  service,
  serviceGroups,
  neighborhoods,
  pending,
  onCancel,
  onSave,
}: {
  service?: Professional;
  serviceGroups: ServiceGroup[];
  neighborhoods: string[];
  pending: boolean;
  onCancel: () => void;
  onSave: (form: FormData) => void;
}) {
  const [serviceType, setServiceType] = useState<ServiceType>(
    service?.serviceType || serviceGroups[0]?.services[0]?.id || "",
  );
  const [durationMode, setDurationMode] = useState<"day" | "hours">(
    service?.duration === 480 ? "day" : "hours",
  );
  const [hours, setHours] = useState(String((service?.duration || 60) / 60));
  const [selectedRegions, setSelectedRegions] = useState<string[]>(
    service?.neighborhoods || [],
  );
  return (
    <form
      className="rounded-xl border border-line bg-cream p-5 grid gap-4.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(new FormData(event.currentTarget));
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div>
          <h3>{service ? "Editar serviço" : "Novo serviço"}</h3>
          <p>Defina uma oferta clara para o cliente encontrar e agendar.</p>
        </div>
        {service && (
          <button
            type="button"
            className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
            onClick={onCancel}
          >
            Cancelar
          </button>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Tipo de serviço
          <ServiceSelect
            name="serviceType"
            required
            serviceGroups={serviceGroups}
            value={serviceType}
            onValueChange={(value) => {
              if (value !== "all") setServiceType(value);
            }}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Nome que o cliente verá
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            name="title"
            required
            minLength={5}
            maxLength={100}
            defaultValue={service?.title}
            placeholder="Ex.: Limpeza residencial completa"
          />
        </label>
      </div>
      <label className="grid gap-1.5 text-sm font-bold text-forest">
        Descrição do serviço
        <textarea
          className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
          name="bio"
          required
          minLength={20}
          maxLength={1200}
          rows={4}
          defaultValue={service?.bio}
          placeholder="Explique o que está incluso, o que o cliente precisa preparar e os limites do atendimento."
        />
      </label>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Valor do serviço (R$)
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            type="number"
            name="price"
            required
            min={10}
            max={5000}
            step="0.01"
            defaultValue={service ? service.price / 100 : ""}
          />
        </label>
        <fieldset className="grid gap-1.5 text-sm font-bold text-forest">
          <legend>Duração estimada</legend>
          <div className="flex gap-2">
            <button
              className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-bold transition ${durationMode === "day" ? "border-coral bg-[#fff6f2] text-coral-dark" : "border-line bg-paper text-forest hover:bg-mint"}`}
              type="button"
              onClick={() => setDurationMode("day")}
            >
              Por dia
            </button>
            <button
              className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-bold transition ${durationMode === "hours" ? "border-coral bg-[#fff6f2] text-coral-dark" : "border-line bg-paper text-forest hover:bg-mint"}`}
              type="button"
              onClick={() => setDurationMode("hours")}
            >
              Por horas
            </button>
          </div>
          {durationMode === "day" ? (
            <p className="text-sm font-normal text-muted">
              Um dia corresponde a até 8 horas de atendimento.
            </p>
          ) : (
            <label className="grid gap-1 text-sm font-normal text-muted">
              Quantas horas?
              <input
                className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                type="number"
                min="0.5"
                max="8"
                step="0.5"
                value={hours}
                required
                onChange={(event) => setHours(event.target.value)}
              />
            </label>
          )}
          <input
            name="duration"
            type="hidden"
            value={
              durationMode === "day" ? 480 : Math.round(Number(hours || 0) * 60)
            }
          />
        </fieldset>
      </div>
      <fieldset className="grid gap-3 rounded-xl border border-line bg-paper p-4">
        <legend className="px-1 text-sm font-bold text-forest">
          Regiões Administrativas atendidas
        </legend>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <span>
            {selectedRegions.length} de {neighborhoods.length} selecionadas
          </span>
          <button
            type="button"
            className="font-bold text-forest transition hover:text-coral-dark"
            onClick={() =>
              setSelectedRegions(
                selectedRegions.length === neighborhoods.length
                  ? []
                  : [...neighborhoods],
              )
            }
          >
            {selectedRegions.length === neighborhoods.length
              ? "Limpar seleção"
              : "Selecionar todas"}
          </button>
        </div>
        <div className="grid max-h-52 gap-2 overflow-auto sm:grid-cols-2">
          {neighborhoods.map((neighborhood) => (
            <label
              className="flex items-center gap-2 text-sm font-bold text-forest"
              key={neighborhood}
            >
              <input
                className="size-4 accent-coral"
                name="neighborhoods"
                type="checkbox"
                value={neighborhood}
                checked={selectedRegions.includes(neighborhood)}
                onChange={(event) =>
                  setSelectedRegions((regions) =>
                    event.target.checked
                      ? [...regions, neighborhood]
                      : regions.filter((region) => region !== neighborhood),
                  )
                }
              />
              {neighborhood}
            </label>
          ))}
        </div>
      </fieldset>
      <button
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
        disabled={pending}
      >
        <Check size={18} />
        {pending
          ? "Salvando…"
          : service
            ? "Salvar alterações"
            : "Adicionar serviço"}
      </button>
    </form>
  );
}

export function ProfessionalView({
  services,
  bookings,
  schedules,
  busy,
  neighborhoods,
  serviceGroups,
  viewer,
  onAuth,
  onRefresh,
}: ProfessionalViewProps) {
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const [day, setDay] = useState(addDays(localDate(), 1));
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [editingService, setEditingService] = useState<Professional | null>(
    null,
  );
  const [addingService, setAddingService] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [mediaPending, setMediaPending] = useState(false);
  const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const professionalId = viewer?.professionalId;
  const [scheduleDraft, setScheduleDraft] = useState<ScheduleDraft[]>(() =>
    days.map((_, weekday) => {
      const schedule = schedules.find(
        (item) =>
          item.professionalId === professionalId && item.weekday === weekday,
      );
      return {
        weekday,
        enabled: Boolean(schedule),
        start: minuteToTime(schedule?.start ?? 480),
        end: minuteToTime(schedule?.end ?? 1080),
      };
    }),
  );
  const blocked = busy.some(
    (interval) =>
      interval.professionalId === professionalId &&
      interval.start === atMinute(day, 0).toISOString() &&
      interval.end === atMinute(day, 1440).toISOString(),
  );
  const metrics = professionalMetrics(bookings);
  const regions = [
    ...new Set(services.flatMap((service) => service.neighborhoods)),
  ];
  const professionalName = services[0]?.name || viewer?.name || "";
  const avatarUrl = services[0]?.avatarUrl;
  const gallery = services[0]?.gallery || [];

  function fileExtension(file: File) {
    const extension = file.name.split(".").pop()?.toLowerCase();
    return extension && ["jpg", "jpeg", "png", "webp"].includes(extension)
      ? extension
      : null;
  }

  async function uploadMedia(file: File, folder: "avatar" | "gallery") {
    const extension = fileExtension(file);
    if (
      !extension ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setMessage("Envie uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("Cada foto pode ter no máximo 5 MB.");
      return;
    }
    const client = createClient();
    if (!client || !viewer) {
      setMessage("O envio de fotos está temporariamente indisponível.");
      return;
    }
    const path = `${viewer.id}/${folder}/${crypto.randomUUID()}.${extension}`;
    setMediaPending(true);
    setMessage("");
    try {
      const { error } = await client.storage
        .from("professional-media")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        setMessage("Não foi possível enviar esta foto. Tente novamente.");
        return;
      }
      const result =
        folder === "avatar"
          ? await saveProfessionalAvatar(path)
          : await addProfessionalGalleryImage(path);
      if (!result.ok) {
        await client.storage.from("professional-media").remove([path]);
        setMessage(result.message);
        return;
      }
      setMessage(result.message);
      onRefresh();
    } catch {
      setMessage("Não foi possível enviar esta foto. Tente novamente.");
    } finally {
      setMediaPending(false);
    }
  }

  function removeGalleryImage(id: string) {
    setMediaPending(true);
    setMessage("");
    void deleteProfessionalGalleryImage(id)
      .then((result) => {
        setMessage(result.message);
        if (result.ok) onRefresh();
      })
      .catch(() => setMessage("Não foi possível remover esta foto."))
      .finally(() => setMediaPending(false));
  }
  function run(
    work: () => Promise<{ ok: boolean; message: string }>,
    success: string,
    onSuccess?: () => void,
  ) {
    startTransition(async () => {
      try {
        const result = await work();
        setMessage(result.ok ? success : result.message);
        if (result.ok) {
          onSuccess?.();
          onRefresh();
        }
      } catch {
        setMessage("Não foi possível salvar a alteração. Tente novamente.");
      }
    });
  }

  function openBilling(path: "/api/plano/assinar" | "/api/plano/gerenciar") {
    startTransition(async () => {
      try {
        const response = await fetch(path, { method: "POST" });
        const result = (await response.json()) as {
          error?: string;
          url?: string;
        };
        if (!response.ok || !result.url) {
          setMessage(result.error || "Não foi possível abrir o pagamento.");
          return;
        }
        window.location.assign(result.url);
      } catch {
        setMessage("Não foi possível abrir o pagamento.");
      }
    });
  }

  if (!viewer)
    return (
      <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-[#c9cec8] bg-white/45 p-10 text-center">
        <CalendarDays size={36} />
        <h3>Organize sua agenda e seus serviços.</h3>
        <p>Entre na sua conta para acessar ou criar o painel profissional.</p>
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
          onClick={onAuth}
        >
          Entrar na minha conta
        </button>
      </div>
    );

  if (!professionalId)
    return (
      <div className="grid justify-items-center gap-4 rounded-2xl border border-line bg-paper p-8 text-center shadow-card">
        <span className="flex items-center gap-2 text-[.69rem] font-extrabold tracking-[.14em] text-coral-dark">
          COMECE SEU PERFIL
        </span>
        <h2>Transforme sua conta em profissional</h2>
        <p className="max-w-xl text-muted">
          Complete seus dados pessoais. Depois, cadastre serviços, preços,
          horários e as regiões atendidas por cada serviço.
        </p>
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
          onClick={onAuth}
        >
          Completar cadastro <Plus size={18} />
        </button>
      </div>
    );

  const subscription = viewer.subscription;
  const checkedAt = viewer.subscriptionCheckedAt;
  const planEnd =
    subscription?.status === "trial"
      ? subscription.trialEndsAt
      : subscription?.currentPeriodEndsAt;
  const planIsCurrent = Boolean(
    planEnd &&
    checkedAt &&
    Date.parse(planEnd) > Date.parse(checkedAt) &&
    subscription?.status !== "cancelled",
  );
  const planIsTrial = subscription?.status === "trial" && planIsCurrent;
  const daysRemaining =
    planEnd && checkedAt
      ? Math.max(
          0,
          Math.ceil((Date.parse(planEnd) - Date.parse(checkedAt)) / 86_400_000),
        )
      : 0;

  function saveSchedule() {
    const windows = scheduleDraft
      .filter((item) => item.enabled)
      .map((item) => ({
        weekday: item.weekday,
        start: timeToMinute(item.start),
        end: timeToMinute(item.end),
      }));
    run(() => setSchedule(windows), "Horários de atendimento atualizados.");
  }

  function handleServiceSave(form: FormData) {
    const service = editingService;
    run(
      () =>
        saveProfessionalService({
          id: service?.id ?? null,
          serviceType: form.get("serviceType"),
          title: form.get("title"),
          bio: form.get("bio"),
          price: Math.round(Number(form.get("price")) * 100),
          duration: Number(form.get("duration")),
          neighborhoods: form.getAll("neighborhoods"),
        }),
      service ? "Serviço atualizado." : "Serviço adicionado ao seu catálogo.",
      () => {
        setEditingService(null);
        setAddingService(false);
      },
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
      <aside className="h-fit rounded-2xl border border-line bg-paper p-5 shadow-soft grid gap-4.5">
        <div className="flex items-center gap-3">
          <div className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-mint font-display font-extrabold text-forest">
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt={`Foto de ${professionalName}`}
                fill
                sizes="48px"
                className="object-cover"
              />
            ) : (
              professionalName
                .split(" ")
                .slice(0, 2)
                .map((part) => part[0])
                .join("")
            )}
          </div>
          <div>
            <h3>{professionalName}</h3>
            <p>Conta profissional</p>
          </div>
        </div>
        <div className="grid gap-1.5 rounded-lg bg-cream p-3 text-sm">
          <strong>
            {services.filter((service) => service.status === "active").length}{" "}
            serviços ativos
          </strong>
          <span>{regions.length} Regiões Administrativas atendidas</span>
        </div>
        <section
          aria-labelledby="subscription-title"
          className={`grid gap-3 rounded-xl border p-4 ${planIsCurrent ? "border-[#b9d5c7] bg-[#f1f8f3]" : "border-[#f1c4b5] bg-[#fff5f1]"}`}
        >
          <div className="flex items-start gap-2.5">
            <span
              className={`grid size-9 shrink-0 place-items-center rounded-lg ${planIsCurrent ? "bg-mint text-forest" : "bg-[#fce2da] text-coral-dark"}`}
            >
              <CreditCard size={18} />
            </span>
            <div className="min-w-0">
              <span
                id="subscription-title"
                className="block text-xs font-extrabold tracking-[.12em] text-muted"
              >
                PLANO PROFISSIONAL
              </span>
              <strong className="block text-forest">
                {planIsTrial
                  ? "Primeiro mês gratuito"
                  : planIsCurrent
                    ? "Plano ativo"
                    : "Renovação necessária"}
              </strong>
            </div>
          </div>
          {subscription ? (
            <p className="text-sm text-copy">
              {planIsTrial
                ? `${daysRemaining} ${daysRemaining === 1 ? "dia gratuito restante" : "dias gratuitos restantes"}. Depois, R$ 80 por mês.`
                : planIsCurrent
                  ? `Seu plano está ativo até ${formatPlanDate(planEnd)}. Valor: R$ 80 por mês.`
                  : `O período atual terminou em ${formatPlanDate(planEnd)}. Renove o plano de R$ 80 por mês para continuar recebendo novos agendamentos.`}
            </p>
          ) : (
            <p className="text-sm text-copy">
              Seu plano profissional está sendo preparado.
            </p>
          )}
          {viewer.billingEnabled && planIsCurrent && !planIsTrial && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-forest-3 bg-paper px-3 py-2 text-sm font-bold text-forest transition hover:bg-mint disabled:cursor-not-allowed disabled:opacity-60"
              disabled={pending}
              onClick={() => openBilling("/api/plano/gerenciar")}
            >
              Gerenciar pagamento
            </button>
          )}
          {viewer.billingEnabled && !planIsCurrent && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-coral px-3 py-2 text-sm font-bold text-white transition hover:bg-coral-dark disabled:cursor-not-allowed disabled:opacity-60"
              disabled={pending}
              onClick={() => openBilling("/api/plano/assinar")}
            >
              Assinar por R$ 80/mês
            </button>
          )}
        </section>
        <div>
          <h3 className="flex items-center gap-2">
            <Clock3 size={17} /> Sua semana de trabalho
          </h3>
          <p className="flex items-center gap-1.5 text-[.79rem] text-muted">
            Defina os dias e os horários. A agenda se aplica a todos os seus
            serviços.
          </p>
          <div className="mt-3 grid gap-2">
            {scheduleDraft.map((item) => (
              <div
                className="grid grid-cols-[72px_1fr_1fr] items-center gap-2"
                key={item.weekday}
              >
                <label className="flex items-center gap-2 text-sm font-bold text-forest">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    disabled={pending}
                    onChange={(event) =>
                      setScheduleDraft((current) =>
                        current.map((row) =>
                          row.weekday === item.weekday
                            ? { ...row, enabled: event.target.checked }
                            : row,
                        ),
                      )
                    }
                  />
                  {days[item.weekday]}
                </label>
                <input
                  className="min-h-9 rounded-lg border border-line bg-paper px-2 text-sm text-ink outline-none focus:border-forest-3"
                  aria-label={`Início de ${days[item.weekday]}`}
                  type="time"
                  step="1800"
                  value={item.start}
                  disabled={!item.enabled || pending}
                  onChange={(event) =>
                    setScheduleDraft((current) =>
                      current.map((row) =>
                        row.weekday === item.weekday
                          ? { ...row, start: event.target.value }
                          : row,
                      ),
                    )
                  }
                />
                <input
                  className="min-h-9 rounded-lg border border-line bg-paper px-2 text-sm text-ink outline-none focus:border-forest-3"
                  aria-label={`Fim de ${days[item.weekday]}`}
                  type="time"
                  step="1800"
                  value={item.end}
                  disabled={!item.enabled || pending}
                  onChange={(event) =>
                    setScheduleDraft((current) =>
                      current.map((row) =>
                        row.weekday === item.weekday
                          ? { ...row, end: event.target.value }
                          : row,
                      ),
                    )
                  }
                />
              </div>
            ))}
            <button
              type="button"
              className="mt-1 inline-flex min-h-10 items-center justify-center rounded-lg border border-forest-3 bg-paper px-3 py-2 text-sm font-bold text-forest transition hover:bg-mint disabled:cursor-not-allowed disabled:opacity-60"
              disabled={pending}
              onClick={saveSchedule}
            >
              Salvar horários
            </button>
          </div>
        </div>
        <div className="grid gap-4.5">
          <h3 className="flex items-center gap-2">
            <CalendarDays size={17} /> Bloquear um dia
          </h3>
          <p className="flex items-center gap-1.5 text-[.79rem] text-muted">
            Reserve dias para folgas ou atendimentos fora do Chamaí.
          </p>
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            aria-label="Dia para bloquear"
            type="date"
            value={day}
            min={localDate()}
            max={addDays(localDate(), 60)}
            onChange={(event) => setDay(event.target.value)}
          />
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 border border-forest-3 bg-transparent text-forest hover:bg-mint"
            disabled={pending || !day}
            onClick={() =>
              run(
                () => setDayBlock(day, !blocked),
                blocked ? "Dia liberado." : "Dia bloqueado.",
              )
            }
          >
            {blocked ? "Liberar este dia" : "Bloquear este dia"}
            {blocked && <Check size={16} />}
          </button>
        </div>
        {message && (
          <p
            role="status"
            className="rounded-lg bg-[#f9e5df] p-3 text-sm text-[#7d3e32]"
          >
            {message}
          </p>
        )}
      </aside>
      <div className="min-w-0">
        <section className="mb-8" aria-labelledby="metrics-title">
          <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div>
              <span className="flex items-center gap-2 text-[.69rem] font-extrabold tracking-[.14em] text-coral-dark">
                ÚLTIMOS 30 DIAS
              </span>
              <h2 id="metrics-title">Visão geral</h2>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#3e6559]">
              <BarChart3 size={15} /> Atualizado pela agenda
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <article className="grid gap-3 rounded-xl border border-line bg-paper p-4 shadow-soft">
              <span className="grid size-10 place-items-center rounded-xl bg-mint text-forest">
                <CircleCheckBig size={19} />
              </span>
              <div className="grid gap-1.5">
                <strong className="font-display text-2xl leading-none text-forest">
                  {metrics.attendedLast30Days}
                </strong>
                <span className="text-sm leading-snug text-muted">
                  atendimentos concluídos
                </span>
              </div>
            </article>
            <article className="grid gap-3 rounded-xl border border-line bg-paper p-4 shadow-soft">
              <span className="grid size-10 place-items-center rounded-xl bg-[#fce2da] text-coral-dark">
                <BarChart3 size={19} />
              </span>
              <div className="grid gap-1.5">
                <strong className="font-display text-2xl leading-none text-forest">
                  {metrics.completionRate === null
                    ? "—"
                    : `${metrics.completionRate}%`}
                </strong>
                <span className="text-sm leading-snug text-muted">
                  taxa de conclusão
                </span>
              </div>
            </article>
            <article className="grid gap-3 rounded-xl border border-line bg-paper p-4 shadow-soft">
              <span className="grid size-10 place-items-center rounded-xl bg-[#fff0c9] text-[#8a6510]">
                <Star size={19} />
              </span>
              <div className="grid gap-1.5">
                <strong className="font-display text-2xl leading-none text-forest">
                  {metrics.averageRating === null
                    ? "—"
                    : metrics.averageRating.toFixed(1)}
                </strong>
                <span className="text-sm leading-snug text-muted">
                  avaliação média · {metrics.reviewsLast30Days} avaliações
                </span>
              </div>
            </article>
            <article className="grid gap-3 rounded-xl border border-line bg-paper p-4 shadow-soft">
              <span className="grid size-10 place-items-center rounded-xl bg-[#e7effa] text-[#315987]">
                <Timer size={19} />
              </span>
              <div className="grid gap-1.5">
                <strong className="font-display text-2xl leading-none text-forest">
                  {durationMetric(metrics.averageDurationMinutes)}
                </strong>
                <span className="text-sm leading-snug text-muted">
                  duração média agendada
                </span>
              </div>
            </article>
          </div>
          <div className="mt-4 flex flex-col gap-2 rounded-xl bg-cream p-4 text-sm text-muted sm:flex-row sm:gap-4">
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={16} />
              <strong>{metrics.upcomingNext7Days}</strong> nos próximos 7 dias
            </span>
            <span className="inline-flex items-center gap-2">
              <XCircle size={16} />
              <strong>{metrics.cancellationsLast30Days}</strong> cancelados no
              período
            </span>
          </div>
        </section>
        {editingProfile && (
          <form
            className="mt-6 rounded-2xl border border-line bg-paper p-6 shadow-soft grid gap-4.5"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              run(
                () =>
                  saveProfessionalProfile({
                    firstName: form.get("firstName"),
                    lastName: form.get("lastName"),
                    birthDate: form.get("birthDate"),
                    phone: form.get("phone"),
                    name: form.get("name"),
                    neighborhoods: form.getAll("neighborhoods"),
                  }),
                "Perfil atualizado.",
                () => setEditingProfile(false),
              );
            }}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div>
                <span className="flex items-center gap-2 text-[.69rem] font-extrabold tracking-[.14em] text-coral-dark">
                  SEU PERFIL
                </span>
                <h2>Dados pessoais e cobertura</h2>
                <p>
                  As regiões escolhidas valem para todos os serviços ativos.
                </p>
              </div>
              <button
                type="button"
                className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
                onClick={() => setEditingProfile(false)}
              >
                Cancelar
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-sm font-bold text-forest">
                Nome
                <input
                  className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                  name="firstName"
                  autoComplete="given-name"
                  defaultValue={
                    viewer.firstName || viewer.name.split(" ")[0] || ""
                  }
                  required
                  minLength={2}
                  maxLength={50}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-bold text-forest">
                Sobrenome
                <input
                  className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                  name="lastName"
                  autoComplete="family-name"
                  defaultValue={
                    viewer.lastName || viewer.name.split(" ").slice(1).join(" ")
                  }
                  required
                  minLength={2}
                  maxLength={80}
                />
              </label>
              <label className="grid gap-1.5 text-sm font-bold text-forest">
                Celular
                <input
                  className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  defaultValue={viewer.phone || ""}
                  required
                  placeholder="(61) 99999-9999"
                />
              </label>
              <label className="grid gap-1.5 text-sm font-bold text-forest">
                Data de nascimento
                <input
                  className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                  name="birthDate"
                  type="date"
                  defaultValue={viewer.birthDate || ""}
                  required
                />
              </label>
              <label className="grid gap-1.5 text-sm font-bold text-forest sm:col-span-2">
                E-mail da conta
                <input
                  className="min-h-11 w-full rounded-lg border border-line bg-cream px-3 py-2.5 text-muted"
                  value={viewer.email}
                  readOnly
                />
              </label>
            </div>
            <label className="grid gap-1.5 text-sm font-bold text-forest">
              Nome profissional
              <input
                className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                name="name"
                defaultValue={professionalName}
                required
                minLength={3}
                maxLength={80}
              />
            </label>
            <section
              className="grid gap-3 rounded-xl bg-cream p-4"
              aria-labelledby="media-title"
            >
              <div>
                <h3 id="media-title">Fotos do seu trabalho</h3>
                <p className="text-sm">
                  Use uma foto de perfil e até 6 imagens da sua galeria. JPG,
                  PNG ou WebP de até 5 MB.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-forest-3 bg-paper px-4 py-2 text-sm font-bold text-forest transition hover:bg-mint">
                  <ImagePlus size={17} />
                  {avatarUrl
                    ? "Trocar foto de perfil"
                    : "Adicionar foto de perfil"}
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={mediaPending}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void uploadMedia(file, "avatar");
                    }}
                  />
                </label>
                <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-forest-3 bg-paper px-4 py-2 text-sm font-bold text-forest transition hover:bg-mint disabled:cursor-not-allowed disabled:opacity-60">
                  <ImagePlus size={17} />
                  Adicionar à galeria ({gallery.length}/6)
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={mediaPending || gallery.length >= 6}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void uploadMedia(file, "gallery");
                    }}
                  />
                </label>
              </div>
              {gallery.length ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {gallery.map((image) => (
                    <div
                      className="relative aspect-[4/3] overflow-hidden rounded-lg bg-paper"
                      key={image.id}
                    >
                      <Image
                        src={image.url}
                        alt="Foto do seu trabalho"
                        fill
                        sizes="180px"
                        className="object-cover"
                      />
                      <button
                        className="absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-paper/95 text-coral-dark shadow-soft transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                        type="button"
                        aria-label="Remover foto da galeria"
                        disabled={mediaPending}
                        onClick={() => removeGalleryImage(image.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
            <fieldset>
              <legend>Regiões Administrativas atendidas</legend>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {selectedRegions.length} de {neighborhoods.length}{" "}
                  selecionadas
                </span>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
                  onClick={() =>
                    setSelectedRegions(
                      selectedRegions.length === neighborhoods.length
                        ? []
                        : [...neighborhoods],
                    )
                  }
                >
                  {selectedRegions.length === neighborhoods.length
                    ? "Limpar seleção"
                    : "Selecionar todas"}
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 max-h-64 overflow-auto rounded-xl border border-line p-3">
                {neighborhoods.map((neighborhood) => (
                  <label
                    className="flex items-center gap-2 text-sm font-bold text-forest"
                    key={neighborhood}
                  >
                    <input
                      className="size-4 accent-coral"
                      name="neighborhoods"
                      type="checkbox"
                      value={neighborhood}
                      checked={selectedRegions.includes(neighborhood)}
                      onChange={(event) =>
                        setSelectedRegions(
                          event.target.checked
                            ? [...selectedRegions, neighborhood]
                            : selectedRegions.filter(
                                (region) => region !== neighborhood,
                              ),
                        )
                      }
                    />
                    {neighborhood}
                  </label>
                ))}
              </div>
            </fieldset>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
              disabled={pending}
            >
              Salvar perfil <Check size={17} />
            </button>
          </form>
        )}
        <section className="mt-6 rounded-2xl border border-line bg-paper p-6 shadow-soft grid gap-4.5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div>
              <span className="flex items-center gap-2 text-[.69rem] font-extrabold tracking-[.14em] text-coral-dark">
                SEUS SERVIÇOS
              </span>
              <h2>Catálogo de atendimentos</h2>
              <p>
                Pause temporariamente, edite os detalhes ou exclua um serviço
                sem perder o histórico dos agendamentos.
              </p>
            </div>
            <button
              type="button"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark sm:w-auto"
              onClick={() => {
                setEditingService(null);
                setAddingService(true);
              }}
            >
              <Plus size={17} />
              Adicionar serviço
            </button>
          </div>
          {addingService && (
            <ServiceEditor
              key="new"
              serviceGroups={serviceGroups}
              neighborhoods={neighborhoods}
              pending={pending}
              onCancel={() => setAddingService(false)}
              onSave={handleServiceSave}
            />
          )}
          {editingService && (
            <ServiceEditor
              key={editingService.id}
              service={editingService}
              serviceGroups={serviceGroups}
              neighborhoods={neighborhoods}
              pending={pending}
              onCancel={() => setEditingService(null)}
              onSave={handleServiceSave}
            />
          )}
          <div className="grid gap-3">
            {services.length ? (
              services.map((service) => (
                <article
                  className={`flex flex-col gap-4 rounded-xl border border-line p-4 md:flex-row md:items-start md:justify-between ${service.status === "paused" ? "bg-cream-2 opacity-80" : ""}`}
                  key={service.id}
                >
                  <div className="min-w-0">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-bold ${service.status === "active" ? "bg-[#e6f0e9] text-[#3e6559]" : "bg-[#f9e5df] text-[#7d3e32]"}`}
                    >
                      {service.status === "active" ? "Ativo" : "Pausado"}
                    </span>
                    <h3>{service.title}</h3>
                    <p>{service.bio}</p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 size={14} />
                        {service.duration} min
                      </span>
                      <strong>{money(service.price)}</strong>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={14} />
                        {service.neighborhoods.length} RAs atendidas
                      </span>
                    </div>
                  </div>
                  <div className="flex w-full flex-wrap gap-2 md:w-auto">
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 border border-forest-3 bg-transparent text-forest hover:bg-mint"
                      disabled={pending}
                      onClick={() => {
                        setAddingService(false);
                        setEditingService(service);
                      }}
                    >
                      <Pencil size={16} />
                      Editar
                    </button>
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 border border-forest-3 bg-transparent text-forest hover:bg-mint"
                      disabled={pending}
                      onClick={() =>
                        run(
                          () =>
                            setProfessionalServiceStatus(
                              service.id,
                              service.status === "active" ? "paused" : "active",
                            ),
                          service.status === "active"
                            ? "Serviço pausado."
                            : "Serviço reativado.",
                        )
                      }
                    >
                      {service.status === "active" ? (
                        <>
                          <Clock3 size={16} />
                          Pausar
                        </>
                      ) : (
                        <>
                          <Play size={16} />
                          Reativar
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark text-coral-dark"
                      disabled={pending}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Excluir “${service.title}”? Agendamentos existentes continuarão preservados.`,
                          )
                        )
                          run(
                            () => deleteProfessionalService(service.id),
                            "Serviço excluído.",
                          );
                      }}
                    >
                      <Trash2 size={16} />
                      Excluir
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <div className="rounded-lg bg-cream-2 p-3 text-sm text-muted">
                Você ainda não cadastrou nenhum serviço.
              </div>
            )}
          </div>
        </section>
        <BookingsView
          bookings={bookings}
          professional
          onExplore={() => {}}
          onRefresh={onRefresh}
        />
      </div>
    </div>
  );
}
