"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  BarChart3,
  CalendarDays,
  Check,
  CircleCheckBig,
  Clock3,
  CreditCard,
  ImagePlus,
  Inbox,
  MapPin,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  Star,
  Timer,
  Trash2,
  XCircle,
} from "lucide-react";
import { money } from "@/modules/availability/engine";
import {
  deleteProfessionalService,
  deleteProfessionalServiceGalleryImage,
  saveProfessionalService,
  setProfessionalServiceStatus,
  setSchedule,
} from "@/modules/bookings/actions";
import { uploadProfessionalImage } from "@/modules/media/client";
import {
  durationMetric,
  professionalMetrics,
} from "@/modules/marketplace/metrics";
import type {
  Booking,
  Professional,
  Schedule,
  ServiceGroup,
  ServiceType,
  Viewer,
} from "@/modules/marketplace/types";
import { BookingsView } from "./bookings-view";
import { ServiceSelect } from "./service-select";
import { StatusMessage, type StatusTone } from "./status-message";
import { EmptyState } from "./empty-state";
import { Dialog } from "./dialog";
import { StatusBadge } from "./status-badge";
import { ProfessionalAttention } from "./professional-attention";
import { ProfessionalCalendar } from "./professional-calendar";
import { ProfessionalManualBlocks } from "./professional-manual-blocks";
import { ProfessionalProfileChecklist } from "./professional-profile-checklist";
import { ProfessionalReviews } from "./professional-reviews";

const professionalTabs = [
  { id: "overview", label: "Visão geral", icon: BarChart3 },
  { id: "services", label: "Meus serviços", icon: Plus },
  { id: "bookings", label: "Agendamentos", icon: CalendarDays },
  { id: "availability", label: "Disponibilidade", icon: Clock3 },
  { id: "reviews", label: "Avaliações", icon: MessageSquare },
] as const;

const weekDays = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];
const weekOrder = [1, 2, 3, 4, 5, 6, 0];

type ProfessionalTab = (typeof professionalTabs)[number]["id"];

type ProfessionalViewProps = {
  services: Professional[];
  bookings: Booking[];
  schedules: Schedule[];
  busy: import("@/modules/marketplace/types").BusyInterval[];
  neighborhoods: string[];
  serviceGroups: ServiceGroup[];
  viewer: Viewer | null;
  onAuth: () => void;
  onEditProfile?: () => void;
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

function createScheduleDraft(
  schedules: Schedule[],
  professionalId?: string,
): ScheduleDraft[] {
  return weekDays.map((_, weekday) => {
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
  });
}

function ServiceEditor({
  service,
  serviceGroups,
  neighborhoods,
  pending,
  onCancel,
  onSave,
  onDeleteGalleryImage,
}: {
  service?: Professional;
  serviceGroups: ServiceGroup[];
  neighborhoods: string[];
  pending: boolean;
  onCancel: () => void;
  onSave: (form: FormData, galleryFiles: File[]) => void;
  onDeleteGalleryImage: (imageId: string) => void;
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
  const [galleryFiles, setGalleryFiles] = useState<
    { id: string; file: File; url: string }[]
  >([]);
  const [galleryError, setGalleryError] = useState("");
  const previewUrls = useRef(new Set<string>());
  const existingGallery = service?.gallery || [];
  const galleryCount = existingGallery.length + galleryFiles.length;

  useEffect(
    () => () => {
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  function addGalleryFiles(files: FileList | null) {
    const available = 6 - galleryCount;
    if (!files || available <= 0) {
      setGalleryError("Este serviço já atingiu o limite de 6 fotos.");
      return;
    }
    const valid = Array.from(files).filter((file) => {
      const extension = file.name.split(".").pop()?.toLowerCase();
      return (
        ["jpg", "jpeg", "png", "webp"].includes(extension || "") &&
        ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
        file.size <= 5 * 1024 * 1024
      );
    });
    if (valid.length !== files.length) {
      setGalleryError("Use imagens JPG, PNG ou WebP de até 5 MB.");
    } else if (valid.length > available) {
      setGalleryError(
        `Você pode adicionar mais ${available} foto${available === 1 ? "" : "s"}.`,
      );
    } else {
      setGalleryError("");
    }
    const next = valid.slice(0, available).map((file) => {
      const url = URL.createObjectURL(file);
      previewUrls.current.add(url);
      return { id: crypto.randomUUID(), file, url };
    });
    setGalleryFiles((current) => [...current, ...next]);
  }

  function removePendingGalleryFile(id: string) {
    setGalleryFiles((current) => {
      const removed = current.find((item) => item.id === id);
      if (removed) {
        URL.revokeObjectURL(removed.url);
        previewUrls.current.delete(removed.url);
      }
      return current.filter((item) => item.id !== id);
    });
  }

  return (
    <form
      className="grid gap-5 p-5 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(
          new FormData(event.currentTarget),
          galleryFiles.map((item) => item.file),
        );
      }}
    >
      <p className="text-sm leading-relaxed text-copy">
        Defina o que está incluso, o preço e a área de atendimento.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="ui-label">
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
        <label className="ui-label">
          Nome que o cliente verá
          <input
            className="ui-field"
            name="title"
            required
            minLength={5}
            maxLength={100}
            defaultValue={service?.title}
            placeholder="Ex.: Limpeza residencial completa"
          />
        </label>
      </div>
      <label className="ui-label">
        Descrição do serviço
        <textarea
          className="ui-field"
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
        <label className="ui-label">
          Valor do serviço (R$)
          <input
            className="ui-field"
            type="number"
            name="price"
            required
            min={10}
            max={5000}
            step="0.01"
            defaultValue={service ? service.price / 100 : ""}
          />
        </label>
        <fieldset className="ui-label">
          <legend>Duração estimada</legend>
          <div className="flex gap-2">
            <button
              className="ui-choice"
              aria-pressed={durationMode === "day"}
              type="button"
              onClick={() => setDurationMode("day")}
            >
              Por dia
            </button>
            <button
              className="ui-choice"
              aria-pressed={durationMode === "hours"}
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
                className="ui-field"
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
            className="ui-text-button shrink-0"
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
              className="flex min-h-11 items-center gap-2 rounded-lg bg-cream px-3 py-2 text-sm font-bold text-forest"
              key={neighborhood}
            >
              <input
                className="size-5 shrink-0 accent-forest"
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
      <section className="grid gap-3 rounded-xl border border-line bg-paper p-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h4 className="font-bold text-forest">Fotos deste serviço</h4>
            <p className="text-sm text-muted">
              Mostre resultados do seu trabalho. Até 6 fotos, JPG, PNG ou WebP
              de até 5 MB. As imagens passam por verificação automática de
              conteúdo explícito.
            </p>
          </div>
          <span className="shrink-0 text-sm font-bold text-muted">
            {galleryCount}/6 fotos
          </span>
        </div>
        <label className="ui-button ui-button-secondary w-fit cursor-pointer focus-within:ring-2 focus-within:ring-forest-3">
          <ImagePlus size={17} />
          Adicionar fotos
          <input
            className="sr-only"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={pending || galleryCount >= 6}
            onChange={(event) => {
              addGalleryFiles(event.target.files);
              event.currentTarget.value = "";
            }}
          />
        </label>
        {galleryError && (
          <p className="text-sm text-coral-dark">{galleryError}</p>
        )}
        {galleryCount > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {existingGallery.map((image) => (
              <div
                className="relative aspect-[4/3] overflow-hidden rounded-lg bg-cream"
                key={image.id}
              >
                <Image
                  src={image.url}
                  alt={`Foto do serviço ${service?.title || ""}`}
                  fill
                  sizes="180px"
                  className="object-cover"
                />
                <button
                  className="absolute right-2 top-2 grid size-11 place-items-center rounded-xl bg-paper/95 text-action shadow-soft transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                  type="button"
                  aria-label="Remover foto do serviço"
                  disabled={pending}
                  onClick={() => onDeleteGalleryImage(image.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            {galleryFiles.map((image) => (
              <div
                className="relative aspect-[4/3] overflow-hidden rounded-lg bg-cream"
                key={image.id}
              >
                <Image
                  src={image.url}
                  alt={`Prévia de ${image.file.name}`}
                  fill
                  unoptimized
                  sizes="180px"
                  className="object-cover"
                />
                <span className="absolute bottom-2 left-2 rounded-full bg-paper/95 px-2 py-1 text-xs font-bold text-forest">
                  Nova
                </span>
                <button
                  className="absolute right-2 top-2 grid size-11 place-items-center rounded-xl bg-paper/95 text-action shadow-soft transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                  type="button"
                  aria-label={`Remover prévia de ${image.file.name}`}
                  disabled={pending}
                  onClick={() => removePendingGalleryFile(image.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
        {galleryFiles.length > 0 && (
          <p className="text-sm text-muted">
            As novas fotos serão enviadas ao salvar o serviço.
          </p>
        )}
      </section>
      <button className="ui-button ui-button-primary" disabled={pending}>
        <Check size={18} />
        {pending
          ? "Salvando…"
          : service
            ? "Salvar alterações"
            : "Adicionar serviço"}
      </button>
      <button
        type="button"
        className="ui-button ui-button-secondary"
        disabled={pending}
        onClick={onCancel}
      >
        Cancelar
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
  onEditProfile,
  onRefresh,
}: ProfessionalViewProps) {
  const [activeTab, setActiveTab] = useState<ProfessionalTab>("overview");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<StatusTone>("success");
  const [pending, startTransition] = useTransition();
  const [editingService, setEditingService] = useState<Professional | null>(
    null,
  );
  const [addingService, setAddingService] = useState(false);
  const [duplicatingService, setDuplicatingService] =
    useState<Professional | null>(null);
  const professionalId = viewer?.professionalId;
  const [savedScheduleDraft, setSavedScheduleDraft] = useState<ScheduleDraft[]>(
    () => createScheduleDraft(schedules, professionalId),
  );
  const [scheduleDraft, setScheduleDraft] = useState<ScheduleDraft[]>(() =>
    createScheduleDraft(schedules, professionalId),
  );
  const metrics = professionalMetrics(bookings);
  const activeServicesCount = services.filter(
    (service) => service.status === "active",
  ).length;
  const regions = [
    ...new Set(services.flatMap((service) => service.neighborhoods)),
  ];
  const professionalName = services[0]?.name || viewer?.name || "";
  const avatarUrl = services[0]?.avatarUrl;
  const workingDaysCount = scheduleDraft.filter((item) => item.enabled).length;
  const scheduleHasChanges = scheduleDraft.some((item, index) => {
    const saved = savedScheduleDraft[index];
    return (
      !saved ||
      item.enabled !== saved.enabled ||
      item.start !== saved.start ||
      item.end !== saved.end
    );
  });

  function moveTab(event: React.KeyboardEvent<HTMLButtonElement>) {
    const index = professionalTabs.findIndex((tab) => tab.id === activeTab);
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % professionalTabs.length
        : event.key === "ArrowLeft"
          ? (index - 1 + professionalTabs.length) % professionalTabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? professionalTabs.length - 1
              : -1;
    if (nextIndex === -1) return;
    event.preventDefault();
    setActiveTab(professionalTabs[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  function closeServiceEditor() {
    setAddingService(false);
    setEditingService(null);
    setDuplicatingService(null);
  }

  function setFeedback(nextMessage: string, tone: StatusTone) {
    setMessage(nextMessage);
    setMessageTone(tone);
  }

  async function uploadServiceGalleryImage(serviceId: string, file: File) {
    return uploadProfessionalImage(file, "gallery", serviceId);
  }

  function removeServiceGalleryImage(id: string) {
    run(
      () => deleteProfessionalServiceGalleryImage(id),
      "Foto removida do serviço.",
    );
  }
  function run(
    work: () => Promise<{ ok: boolean; message: string }>,
    success: string,
    onSuccess?: () => void,
  ) {
    startTransition(async () => {
      try {
        const result = await work();
        setFeedback(
          result.ok ? success : result.message,
          result.ok ? "success" : "error",
        );
        if (result.ok) {
          onSuccess?.();
          onRefresh();
        }
      } catch {
        setFeedback(
          "Não foi possível salvar a alteração. Tente novamente.",
          "error",
        );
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
          setFeedback(
            result.error || "Não foi possível abrir o pagamento.",
            "error",
          );
          return;
        }
        window.location.assign(result.url);
      } catch {
        setFeedback("Não foi possível abrir o pagamento.", "error");
      }
    });
  }

  if (!viewer)
    return (
      <EmptyState
        icon={CalendarDays}
        title="Sua agenda de trabalho, em um só lugar"
        description="Entre na sua conta para acompanhar pedidos, organizar seus horários e divulgar seus serviços."
      >
        <button className="ui-button ui-button-primary" onClick={onAuth}>
          Entrar na minha conta
        </button>
      </EmptyState>
    );

  if (!professionalId)
    return (
      <EmptyState
        icon={Plus}
        title="Comece seu perfil profissional"
        description="Complete seus dados pessoais. Depois, cadastre seus serviços, preços, horários e regiões atendidas."
      >
        <button className="ui-button ui-button-primary" onClick={onAuth}>
          Completar cadastro <Plus size={18} />
        </button>
      </EmptyState>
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
    const savedDraft = scheduleDraft.map((item) => ({ ...item }));
    const windows = scheduleDraft
      .filter((item) => item.enabled)
      .map((item) => ({
        weekday: item.weekday,
        start: timeToMinute(item.start),
        end: timeToMinute(item.end),
      }));
    run(
      () => setSchedule(windows),
      "Horários de atendimento atualizados.",
      () => setSavedScheduleDraft(savedDraft),
    );
  }

  function handleServiceSave(form: FormData, galleryFiles: File[]) {
    const service = editingService;
    startTransition(async () => {
      try {
        const result = await saveProfessionalService({
          id: service?.id ?? null,
          serviceType: form.get("serviceType"),
          title: form.get("title"),
          bio: form.get("bio"),
          price: Math.round(Number(form.get("price")) * 100),
          duration: Number(form.get("duration")),
          neighborhoods: form.getAll("neighborhoods"),
        });
        if (!result.ok || !result.id) {
          setFeedback(
            result.ok
              ? "Não foi possível identificar o serviço salvo."
              : result.message,
            "error",
          );
          return;
        }
        const uploads = await Promise.all(
          galleryFiles.map((file) =>
            uploadServiceGalleryImage(result.id!, file),
          ),
        );
        const uploaded = uploads.filter((upload) => upload.ok).length;
        const firstFailure = uploads.find((upload) => !upload.ok);
        const success = service
          ? "Serviço atualizado."
          : "Serviço adicionado ao seu catálogo.";
        setFeedback(
          uploaded === galleryFiles.length
            ? success
            : `${success} ${uploaded} de ${galleryFiles.length} fotos foram enviadas. ${firstFailure?.message || ""}`,
          uploaded === galleryFiles.length ? "success" : "error",
        );
        setEditingService(null);
        setAddingService(false);
        onRefresh();
      } catch {
        setFeedback(
          "Não foi possível salvar o serviço. Tente novamente.",
          "error",
        );
      }
    });
  }

  return (
    <div className="grid min-w-0 gap-6">
      <div
        role="tablist"
        aria-label="Seções do painel profissional"
        className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-cream-2 p-1 sm:flex sm:flex-wrap sm:w-fit"
      >
        {professionalTabs.map((tab, index) => (
          <button
            key={tab.id}
            type="button"
            id={`professional-tab-${tab.id}`}
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`professional-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={moveTab}
            className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition-colors sm:px-4 ${activeTab === tab.id ? "bg-paper text-forest shadow-soft" : "text-copy hover:bg-paper/60"}`}
          >
            <tab.icon size={17} aria-hidden="true" className="shrink-0" />
            {tab.label}
          </button>
        ))}
      </div>
      {message && <StatusMessage message={message} tone={messageTone} />}
      {activeTab === "overview" && (
        <div className="grid gap-4">
          {viewer && (
            <ProfessionalProfileChecklist
              viewer={viewer}
              services={services}
              schedules={schedules}
              onEdit={onEditProfile}
            />
          )}
          <ProfessionalAttention
            bookings={bookings}
            subscription={subscription}
          />
          <ProfessionalCalendar bookings={bookings} />
        </div>
      )}
      <div
        id="professional-panel-overview"
        role="tabpanel"
        aria-labelledby="professional-tab-overview"
        tabIndex={0}
        hidden={activeTab !== "overview"}
        className={
          activeTab === "overview"
            ? "grid min-w-0 gap-6 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-3 lg:grid-cols-[320px_minmax(0,1fr)]"
            : "hidden"
        }
      >
        <aside className="ui-panel order-2 grid min-w-0 gap-6 self-start lg:order-1 lg:p-5">
          <div className="flex items-center gap-3">
            <div className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-mint font-display text-lg font-extrabold text-forest">
              {avatarUrl ? (
                <Image
                  src={avatarUrl}
                  alt={`Foto de ${professionalName}`}
                  fill
                  sizes="56px"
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
            <div className="min-w-0">
              <h3 className="font-display text-lg font-extrabold leading-snug text-forest">
                {professionalName}
              </h3>
              <p className="mt-1 text-sm text-copy">Seu perfil profissional</p>
            </div>
          </div>
          <div className="grid gap-2 rounded-xl border border-line bg-cream p-4 text-sm text-copy">
            <strong>
              {activeServicesCount}{" "}
              {activeServicesCount === 1 ? "serviço ativo" : "serviços ativos"}
            </strong>
            <span>{regions.length} Regiões Administrativas atendidas</span>
          </div>
          <section
            aria-labelledby="subscription-title"
            className={`grid gap-3 rounded-xl border p-4 ${planIsCurrent ? "border-success-text/25 bg-success-bg" : "border-danger-text/25 bg-danger-bg"}`}
          >
            <div className="flex items-start gap-2.5">
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-lg ${planIsCurrent ? "bg-mint text-forest" : "bg-paper/70 text-coral-dark"}`}
              >
                <CreditCard size={18} />
              </span>
              <div className="min-w-0">
                <span
                  id="subscription-title"
                  className="block text-sm font-bold text-copy"
                >
                  Plano profissional
                </span>
                <strong className="mt-1 block font-display text-lg font-extrabold text-forest">
                  {planIsTrial
                    ? "Primeiro mês gratuito"
                    : planIsCurrent
                      ? "Plano Pro ativo"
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
            {viewer.billingEnabled && viewer.billingCustomerPresent && (
              <button
                type="button"
                className="ui-button ui-button-secondary"
                disabled={pending}
                onClick={() => openBilling("/api/plano/gerenciar")}
              >
                Gerenciar pagamento
              </button>
            )}
            {viewer.billingEnabled && !planIsCurrent && (
              <button
                type="button"
                className="ui-button ui-button-primary"
                disabled={pending}
                onClick={() => openBilling("/api/plano/assinar")}
              >
                Assinar por R$ 80/mês
              </button>
            )}
          </section>
        </aside>
        <div className="order-1 min-w-0 lg:order-2">
          <section className="min-w-0" aria-labelledby="metrics-title">
            <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <div>
                <span className="text-sm font-bold text-copy">
                  Últimos 30 dias
                </span>
                <h2
                  id="metrics-title"
                  className="ui-section-title mt-1 scroll-mt-28"
                >
                  Visão geral
                </h2>
              </div>
              <StatusBadge tone={planIsCurrent ? "success" : "error"}>
                <CreditCard size={15} aria-hidden="true" />
                {planIsTrial
                  ? "Primeiro mês gratuito"
                  : planIsCurrent
                    ? "Pro ativo"
                    : "Renovação necessária"}
              </StatusBadge>
            </div>
            <p className="mb-4 inline-flex items-center gap-2 text-sm text-copy">
              <BarChart3 size={15} /> Atualizado pela agenda
            </p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <article className="grid gap-3 rounded-xl border border-line bg-paper p-4">
                <span className="grid size-10 place-items-center rounded-xl bg-mint text-forest">
                  <CircleCheckBig size={19} />
                </span>
                <div className="grid gap-1.5">
                  <strong className="font-display text-3xl font-extrabold leading-none text-forest">
                    {metrics.attendedLast30Days}
                  </strong>
                  <span className="text-sm leading-snug text-muted">
                    atendimentos concluídos
                  </span>
                </div>
              </article>
              <article className="grid gap-3 rounded-xl border border-line bg-paper p-4">
                <span className="grid size-10 place-items-center rounded-xl bg-danger-bg text-coral-dark">
                  <BarChart3 size={19} />
                </span>
                <div className="grid gap-1.5">
                  <strong className="font-display text-3xl font-extrabold leading-none text-forest">
                    {metrics.completionRate === null
                      ? "—"
                      : `${metrics.completionRate}%`}
                  </strong>
                  <span className="text-sm leading-snug text-muted">
                    taxa de conclusão
                  </span>
                </div>
              </article>
              <article className="grid gap-3 rounded-xl border border-line bg-paper p-4">
                <span className="grid size-10 place-items-center rounded-xl bg-warning-bg text-warning-text">
                  <Star size={19} />
                </span>
                <div className="grid gap-1.5">
                  <strong className="font-display text-3xl font-extrabold leading-none text-forest">
                    {metrics.averageRating === null
                      ? "—"
                      : new Intl.NumberFormat("pt-BR", {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        }).format(metrics.averageRating)}
                  </strong>
                  <span className="text-sm leading-snug text-muted">
                    avaliação média · {metrics.reviewsLast30Days}{" "}
                    {metrics.reviewsLast30Days === 1
                      ? "avaliação"
                      : "avaliações"}
                  </span>
                </div>
              </article>
              <article className="grid gap-3 rounded-xl border border-line bg-paper p-4">
                <span className="grid size-10 place-items-center rounded-xl bg-info-bg text-info-text">
                  <Timer size={19} />
                </span>
                <div className="grid gap-1.5">
                  <strong className="font-display text-3xl font-extrabold leading-none text-forest">
                    {durationMetric(metrics.averageDurationMinutes)}
                  </strong>
                  <span className="text-sm leading-snug text-muted">
                    duração média agendada
                  </span>
                </div>
              </article>
              <article className="grid gap-3 rounded-xl border border-line bg-paper p-4">
                <span className="grid size-10 place-items-center rounded-xl bg-cream text-coral-dark">
                  <Inbox size={19} />
                </span>
                <div className="grid gap-1.5">
                  <strong className="font-display text-3xl font-extrabold leading-none text-forest">
                    {metrics.requestsLast30Days}
                  </strong>
                  <span className="text-sm leading-snug text-muted">
                    pedidos recebidos
                  </span>
                </div>
              </article>
              <article className="grid gap-3 rounded-xl border border-line bg-paper p-4">
                <span className="grid size-10 place-items-center rounded-xl bg-mint text-forest">
                  <Check size={19} />
                </span>
                <div className="grid gap-1.5">
                  <strong className="font-display text-3xl font-extrabold leading-none text-forest">
                    {metrics.confirmedLast30Days}
                  </strong>
                  <span className="text-sm leading-snug text-muted">
                    pedidos aceitos
                  </span>
                </div>
              </article>
              <article className="grid gap-3 rounded-xl border border-line bg-paper p-4">
                <span className="grid size-10 place-items-center rounded-xl bg-warning-bg text-warning-text">
                  <CreditCard size={19} />
                </span>
                <div className="grid gap-1.5">
                  <strong className="font-display text-xl font-extrabold leading-none text-forest">
                    {money(metrics.estimatedRevenueLast30Days)}
                  </strong>
                  <span className="text-sm leading-snug text-muted">
                    estimativa concluída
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
        </div>
      </div>
      <div
        id="professional-panel-services"
        role="tabpanel"
        aria-labelledby="professional-tab-services"
        tabIndex={0}
        hidden={activeTab !== "services"}
        className={
          activeTab === "services"
            ? "min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-3"
            : "hidden"
        }
      >
        <section
          id="professional-services"
          aria-labelledby="services-title"
          className="ui-panel grid gap-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
            <div>
              <h2 id="services-title" className="ui-section-title">
                Meus serviços
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-copy">
                Pause temporariamente, edite os detalhes ou exclua um serviço
                sem perder o histórico dos agendamentos.
              </p>
            </div>
            <button
              type="button"
              className="ui-button ui-button-primary w-full sm:w-auto"
              onClick={() => {
                setEditingService(null);
                setAddingService(true);
                setMessage("");
              }}
            >
              <Plus size={17} />
              Adicionar serviço
            </button>
          </div>
          <div className="grid gap-3">
            {services.length ? (
              services.map((service) => (
                <article
                  className={`flex min-w-0 flex-col gap-4 rounded-2xl border border-line p-4 sm:p-5 ${service.status === "paused" ? "bg-cream-2" : "bg-cream/50"}`}
                  key={service.id}
                >
                  <div className="min-w-0">
                    <StatusBadge
                      tone={service.status === "active" ? "success" : "error"}
                    >
                      {service.status === "active" ? "Ativo" : "Pausado"}
                    </StatusBadge>
                    <h3 className="mt-3 font-display text-lg font-extrabold leading-snug text-forest sm:text-xl">
                      {service.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-copy wrap-break-word">
                      {service.bio}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 size={14} />
                        {service.duration} min
                      </span>
                      <strong className="font-display text-xl font-extrabold text-forest">
                        {money(service.price)}
                      </strong>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={14} />
                        {service.neighborhoods.length} RAs atendidas
                      </span>
                    </div>
                  </div>
                  <div className="flex w-full flex-wrap gap-2 border-t border-line pt-3">
                    <button
                      type="button"
                      className="ui-button ui-button-secondary"
                      disabled={pending}
                      onClick={() => {
                        setAddingService(false);
                        setEditingService(service);
                        setMessage("");
                      }}
                    >
                      <Pencil size={16} />
                      Editar
                    </button>
                    <button
                      type="button"
                      className="ui-button ui-button-secondary"
                      disabled={pending}
                      onClick={() => {
                        setEditingService(null);
                        setDuplicatingService(service);
                        setAddingService(true);
                        setMessage("");
                      }}
                    >
                      <Plus size={16} />
                      Duplicar
                    </button>
                    <button
                      type="button"
                      className="ui-button ui-button-secondary"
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
                      className="ui-text-button text-action"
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
              <div className="grid justify-items-start gap-3 rounded-lg bg-cream-2 p-4 text-sm text-muted">
                <p>
                  Você ainda não cadastrou nenhum serviço. Um serviço ativo é
                  necessário para aparecer nas buscas.
                </p>
                <button
                  type="button"
                  className="ui-button ui-button-primary"
                  onClick={() => {
                    setAddingService(true);
                    setMessage("");
                  }}
                >
                  <Plus size={17} /> Adicionar meu primeiro serviço
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
      <div
        id="professional-panel-bookings"
        role="tabpanel"
        aria-labelledby="professional-tab-bookings"
        tabIndex={0}
        hidden={activeTab !== "bookings"}
        className={
          activeTab === "bookings"
            ? "min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-3"
            : "hidden"
        }
      >
        <section
          id="professional-bookings"
          aria-labelledby="professional-bookings-title"
          className="min-w-0"
        >
          <h2
            id="professional-bookings-title"
            className="ui-section-title mb-5"
          >
            Meus agendamentos
          </h2>
          <BookingsView
            bookings={bookings}
            professional
            onExplore={() => {}}
            onRefresh={onRefresh}
          />
        </section>{" "}
      </div>
      <div
        id="professional-panel-availability"
        role="tabpanel"
        aria-labelledby="professional-tab-availability"
        tabIndex={0}
        hidden={activeTab !== "availability"}
        className={
          activeTab === "availability"
            ? "min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-3"
            : "hidden"
        }
      >
        <section
          className="ui-panel grid gap-5"
          aria-labelledby="availability-title"
        >
          <div>
            <h2 id="availability-title" className="ui-section-title">
              Disponibilidade
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-copy">
              Organize sua semana de trabalho e reserve dias para folgas ou
              compromissos.
            </p>
          </div>
          <div className="grid min-w-0 gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-forest">
                  Sua semana de trabalho
                </h3>
                <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
                  Ative os dias em que atende e ajuste os horários. Vale para
                  todos os seus serviços.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-3 py-1.5 text-xs font-bold text-forest">
                <CalendarDays size={14} aria-hidden="true" />
                {workingDaysCount}{" "}
                {workingDaysCount === 1 ? "dia ativo" : "dias ativos"}
              </span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-line">
              {weekOrder.map((weekday) => {
                const item = scheduleDraft[weekday];
                return (
                  <div
                    className={`grid min-w-0 items-center gap-x-5 gap-y-3 border-b border-line px-4 py-4 last:border-b-0 sm:px-5 md:grid-cols-[minmax(0,1fr)_300px] ${item.enabled ? "bg-paper" : "bg-cream/70"}`}
                    key={item.weekday}
                  >
                    <label
                      className={`group flex min-h-11 items-center gap-3 ${pending ? "cursor-not-allowed" : "cursor-pointer"}`}
                    >
                      <input
                        className="peer sr-only"
                        type="checkbox"
                        role="switch"
                        aria-label={`Atendimento: ${weekDays[item.weekday]}`}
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
                      <span
                        aria-hidden="true"
                        className="flex h-6 w-11 shrink-0 items-center rounded-full bg-muted/30 p-0.5 transition-colors peer-checked:bg-forest peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-forest-3 peer-disabled:opacity-50 motion-reduce:transition-none"
                      >
                        <span
                          className={`size-5 rounded-full bg-paper shadow-sm transition-transform motion-reduce:transition-none ${item.enabled ? "translate-x-5" : "translate-x-0"}`}
                        />
                      </span>
                      <span className="grid min-w-0 gap-1">
                        <span className="text-sm font-bold text-forest">
                          {weekDays[item.weekday]}
                        </span>
                        <span
                          className={`text-xs ${item.enabled ? "text-forest-3" : "text-muted"}`}
                        >
                          {item.enabled ? "Atendimento ativo" : "Dia de folga"}
                        </span>
                      </span>
                    </label>
                    {item.enabled ? (
                      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,128px),1fr))] gap-3">
                        <label className="grid min-w-0 gap-1.5">
                          <span className="text-xs font-medium text-muted">
                            Início
                          </span>
                          <input
                            className="ui-field min-h-11 bg-cream px-3 py-2 font-semibold tabular-nums"
                            aria-label={`Início: ${weekDays[item.weekday]}`}
                            type="time"
                            step="1800"
                            value={item.start}
                            disabled={pending}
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
                        </label>
                        <label className="grid min-w-0 gap-1.5">
                          <span className="text-xs font-medium text-muted">
                            Fim
                          </span>
                          <input
                            className="ui-field min-h-11 bg-cream px-3 py-2 font-semibold tabular-nums"
                            aria-label={`Fim: ${weekDays[item.weekday]}`}
                            type="time"
                            step="1800"
                            value={item.end}
                            disabled={pending}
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
                        </label>
                      </div>
                    ) : (
                      <span className="hidden text-right text-sm text-muted md:block">
                        Sem atendimento
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
              <p
                className={`max-w-xs text-xs leading-relaxed ${scheduleHasChanges ? "font-bold text-warning-text" : "text-muted"}`}
                role="status"
                aria-live="polite"
              >
                {scheduleHasChanges
                  ? "Alterações ainda não salvas."
                  : "Seus horários estão atualizados."}
              </p>
              <button
                type="button"
                className="ui-button ui-button-primary hidden shrink-0 md:inline-flex"
                disabled={pending || !scheduleHasChanges}
                onClick={saveSchedule}
              >
                <Check size={17} aria-hidden="true" />
                {pending ? "Salvando…" : "Salvar horários"}
              </button>
            </div>
            {scheduleHasChanges && (
              <div className="fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 rounded-2xl bg-paper p-3 shadow-card md:hidden">
                <p className="text-xs font-bold text-warning-text">
                  Horários alterados
                </p>
                <button
                  type="button"
                  className="ui-button ui-button-primary min-h-11 shrink-0 px-4 py-2"
                  disabled={pending}
                  onClick={saveSchedule}
                >
                  <Check size={17} aria-hidden="true" />
                  {pending ? "Salvando…" : "Salvar"}
                </button>
              </div>
            )}
          </div>
          <ProfessionalManualBlocks
            busy={busy}
            professionalId={professionalId}
            onRefresh={onRefresh}
          />
        </section>
      </div>
      <div
        id="professional-panel-reviews"
        role="tabpanel"
        aria-labelledby="professional-tab-reviews"
        tabIndex={0}
        hidden={activeTab !== "reviews"}
        className={
          activeTab === "reviews"
            ? "min-w-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest-3"
            : "hidden"
        }
      >
        <ProfessionalReviews bookings={bookings} />
      </div>
      {(addingService || editingService) && (
        <Dialog
          title={
            editingService
              ? "Editar serviço"
              : duplicatingService
                ? "Duplicar serviço"
                : "Adicionar serviço"
          }
          onClose={closeServiceEditor}
          wide
          closeDisabled={pending}
        >
          {message && (
            <div className="px-5 pt-5 sm:px-6">
              <StatusMessage message={message} tone={messageTone} />
            </div>
          )}
          <ServiceEditor
            key={editingService?.id || duplicatingService?.id || "new"}
            service={
              editingService
                ? services.find(
                    (service) => service.id === editingService.id,
                  ) || editingService
                : duplicatingService
                  ? {
                      ...duplicatingService,
                      gallery: [],
                      title: `${duplicatingService.title} (cópia)`,
                    }
                  : undefined
            }
            serviceGroups={serviceGroups}
            neighborhoods={neighborhoods}
            pending={pending}
            onCancel={closeServiceEditor}
            onSave={handleServiceSave}
            onDeleteGalleryImage={removeServiceGalleryImage}
          />
        </Dialog>
      )}
    </div>
  );
}
