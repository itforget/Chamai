"use client";

import { useState, useTransition } from "react";
import {
  BarChart3,
  CalendarDays,
  Check,
  CircleCheckBig,
  Clock3,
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
  saveProfessionalProfile,
  saveProfessionalService,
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

function ServiceEditor({
  service,
  serviceGroups,
  pending,
  onCancel,
  onSave,
}: {
  service?: Professional;
  serviceGroups: ServiceGroup[];
  pending: boolean;
  onCancel: () => void;
  onSave: (form: FormData) => void;
}) {
  const [serviceType, setServiceType] = useState<ServiceType>(
    service?.serviceType || serviceGroups[0]?.services[0]?.id || "",
  );
  return (
    <form
      className="service-editor stack"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(new FormData(event.currentTarget));
      }}
    >
      <div className="admin-section-heading">
        <div>
          <h3>{service ? "Editar serviço" : "Novo serviço"}</h3>
          <p>Defina uma oferta clara para o cliente encontrar e agendar.</p>
        </div>
        {service && (
          <button type="button" className="text-button" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
      <div className="form-grid">
        <label>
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
        <label>
          Nome que o cliente verá
          <input
            name="title"
            required
            minLength={5}
            maxLength={100}
            defaultValue={service?.title}
            placeholder="Ex.: Limpeza residencial completa"
          />
        </label>
      </div>
      <label>
        Descrição do serviço
        <textarea
          name="bio"
          required
          minLength={20}
          maxLength={1200}
          rows={4}
          defaultValue={service?.bio}
          placeholder="Explique o que está incluso, o que o cliente precisa preparar e os limites do atendimento."
        />
      </label>
      <div className="form-grid">
        <label>
          Valor do serviço (R$)
          <input
            type="number"
            name="price"
            required
            min={10}
            max={5000}
            step="0.01"
            defaultValue={service ? service.price / 100 : ""}
          />
        </label>
        <label>
          Duração estimada
          <select name="duration" defaultValue={service?.duration || 60}>
            {Array.from({ length: 16 }, (_, index) => (index + 1) * 30).map(
              (duration) => (
                <option key={duration} value={duration}>
                  {duration < 60
                    ? `${duration} minutos`
                    : `${duration / 60}h${duration % 60 ? ` ${duration % 60} min` : ""}`}
                </option>
              ),
            )}
          </select>
        </label>
      </div>
      <button className="button primary" disabled={pending}>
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
  const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const professionalId = viewer?.professionalId;
  const workdays = schedules
    .filter((schedule) => schedule.professionalId === professionalId)
    .map((schedule) => schedule.weekday);
  const blocked = busy.some(
    (interval) =>
      interval.professionalId === professionalId &&
      interval.start === atMinute(day, 0).toISOString() &&
      interval.end === atMinute(day, 1440).toISOString(),
  );
  const metrics = professionalMetrics(bookings);
  const regions =
    services[0]?.neighborhoods ||
    viewer?.professionalRegions ||
    selectedRegions;
  const professionalName = services[0]?.name || viewer?.name || "";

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

  if (!viewer)
    return (
      <div className="empty-state">
        <CalendarDays size={36} />
        <h3>Organize sua agenda e seus serviços.</h3>
        <p>
          Entre em uma conta profissional para acessar o painel administrativo.
        </p>
        <button className="button primary" onClick={onAuth}>
          Entrar na conta profissional
        </button>
      </div>
    );

  if (viewer.accountType !== "professional")
    return (
      <div className="empty-state">
        <CalendarDays size={36} />
        <h3>Esta é uma conta de cliente.</h3>
        <p>
          Contas profissionais são separadas para manter seus atendimentos,
          métricas e permissões organizados. Crie ou acesse uma conta
          profissional com outro e-mail.
        </p>
      </div>
    );

  if (!professionalId)
    return (
      <form
        className="onboarding stack"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          run(
            () =>
              saveProfessionalProfile({
                name: form.get("name"),
                neighborhoods: form.getAll("neighborhoods"),
              }),
            "Perfil profissional criado. Agora adicione seu primeiro serviço.",
          );
        }}
      >
        <span className="eyebrow">COMECE SEU PERFIL</span>
        <h2>Onde e como você atende?</h2>
        <p className="muted">
          Primeiro configuramos seu perfil e sua cobertura. Depois, você
          cadastra cada serviço com preço e duração próprios.
        </p>
        <label>
          Nome profissional
          <input
            name="name"
            defaultValue={viewer.name}
            required
            minLength={3}
            maxLength={80}
          />
        </label>
        <fieldset>
          <legend>Regiões Administrativas atendidas</legend>
          <div className="region-actions">
            <span>
              {selectedRegions.length} de {neighborhoods.length} selecionadas
            </span>
            <button
              type="button"
              className="text-button"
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
          <div className="checkbox-grid region-grid">
            {neighborhoods.map((neighborhood) => (
              <label key={neighborhood}>
                <input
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
        {message && (
          <p role="status" className="form-message">
            {message}
          </p>
        )}
        <button className="button primary" disabled={pending}>
          Criar meu perfil <Plus size={18} />
        </button>
      </form>
    );

  function toggleWeekday(weekday: number) {
    const next = workdays.includes(weekday)
      ? workdays.filter((item) => item !== weekday)
      : [...workdays, weekday];
    run(() => setSchedule(next), "Dias de atendimento atualizados.");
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
        }),
      service ? "Serviço atualizado." : "Serviço adicionado ao seu catálogo.",
      () => {
        setEditingService(null);
        setAddingService(false);
      },
    );
  }

  return (
    <div className="professional-layout">
      <aside className="schedule-panel stack">
        <div className="pro-panel-heading">
          <div className="avatar">
            {professionalName
              .split(" ")
              .slice(0, 2)
              .map((part) => part[0])
              .join("")}
          </div>
          <div>
            <h3>{professionalName}</h3>
            <p>Conta profissional</p>
          </div>
        </div>
        <div className="pro-service">
          <strong>
            {services.filter((service) => service.status === "active").length}{" "}
            serviços ativos
          </strong>
          <span>{regions.length} Regiões Administrativas atendidas</span>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setSelectedRegions([...regions]);
              setEditingProfile(true);
            }}
          >
            Editar perfil e regiões
          </button>
        </div>
        <div>
          <h3>
            <Clock3 size={17} /> Sua semana de trabalho
          </h3>
          <p className="small muted">
            A agenda se aplica a todos os seus serviços.
          </p>
          <div className="weekdays">
            {days.map((label, index) => (
              <button
                key={label}
                type="button"
                disabled={pending}
                aria-pressed={workdays.includes(index)}
                className={workdays.includes(index) ? "active" : ""}
                onClick={() => toggleWeekday(index)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="stack">
          <h3>
            <CalendarDays size={17} /> Bloquear um dia
          </h3>
          <p className="small muted">
            Reserve dias para folgas ou atendimentos fora do Chamaí.
          </p>
          <input
            aria-label="Dia para bloquear"
            type="date"
            value={day}
            min={localDate()}
            max={addDays(localDate(), 60)}
            onChange={(event) => setDay(event.target.value)}
          />
          <button
            type="button"
            className="button outline"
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
          <p role="status" className="form-message">
            {message}
          </p>
        )}
      </aside>
      <div className="professional-main">
        <section className="metrics-section" aria-labelledby="metrics-title">
          <div className="metrics-heading">
            <div>
              <span className="eyebrow">ÚLTIMOS 30 DIAS</span>
              <h2 id="metrics-title">Visão geral</h2>
            </div>
            <span className="metrics-live">
              <BarChart3 size={15} /> Atualizado pela agenda
            </span>
          </div>
          <div className="metrics-grid">
            <article className="metric-card">
              <span className="metric-icon green">
                <CircleCheckBig size={19} />
              </span>
              <div>
                <strong>{metrics.attendedLast30Days}</strong>
                <span>atendimentos concluídos</span>
              </div>
            </article>
            <article className="metric-card">
              <span className="metric-icon coral">
                <BarChart3 size={19} />
              </span>
              <div>
                <strong>
                  {metrics.completionRate === null
                    ? "—"
                    : `${metrics.completionRate}%`}
                </strong>
                <span>taxa de conclusão</span>
              </div>
            </article>
            <article className="metric-card">
              <span className="metric-icon yellow">
                <Star size={19} />
              </span>
              <div>
                <strong>
                  {metrics.averageRating === null
                    ? "—"
                    : metrics.averageRating.toFixed(1)}
                </strong>
                <span>
                  avaliação média · {metrics.reviewsLast30Days} avaliações
                </span>
              </div>
            </article>
            <article className="metric-card">
              <span className="metric-icon blue">
                <Timer size={19} />
              </span>
              <div>
                <strong>
                  {durationMetric(metrics.averageDurationMinutes)}
                </strong>
                <span>duração média agendada</span>
              </div>
            </article>
          </div>
          <div className="metric-notes">
            <span>
              <CalendarDays size={16} />
              <strong>{metrics.upcomingNext7Days}</strong> nos próximos 7 dias
            </span>
            <span>
              <XCircle size={16} />
              <strong>{metrics.cancellationsLast30Days}</strong> cancelados no
              período
            </span>
          </div>
        </section>
        {editingProfile && (
          <form
            className="admin-section stack"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              run(
                () =>
                  saveProfessionalProfile({
                    name: form.get("name"),
                    neighborhoods: form.getAll("neighborhoods"),
                  }),
                "Perfil e regiões atualizados.",
                () => setEditingProfile(false),
              );
            }}
          >
            <div className="admin-section-heading">
              <div>
                <span className="eyebrow">SEU PERFIL</span>
                <h2>Dados e cobertura</h2>
                <p>
                  As regiões escolhidas valem para todos os serviços ativos.
                </p>
              </div>
              <button
                type="button"
                className="text-button"
                onClick={() => setEditingProfile(false)}
              >
                Cancelar
              </button>
            </div>
            <label>
              Nome profissional
              <input
                name="name"
                defaultValue={professionalName}
                required
                minLength={3}
                maxLength={80}
              />
            </label>
            <fieldset>
              <legend>Regiões Administrativas atendidas</legend>
              <div className="region-actions">
                <span>
                  {selectedRegions.length} de {neighborhoods.length}{" "}
                  selecionadas
                </span>
                <button
                  type="button"
                  className="text-button"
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
              <div className="checkbox-grid region-grid">
                {neighborhoods.map((neighborhood) => (
                  <label key={neighborhood}>
                    <input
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
            <button className="button primary" disabled={pending}>
              Salvar perfil <Check size={17} />
            </button>
          </form>
        )}
        <section className="admin-section stack">
          <div className="admin-section-heading">
            <div>
              <span className="eyebrow">SEUS SERVIÇOS</span>
              <h2>Catálogo de atendimentos</h2>
              <p>
                Pause temporariamente, edite os detalhes ou exclua um serviço
                sem perder o histórico dos agendamentos.
              </p>
            </div>
            <button
              type="button"
              className="button primary"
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
              pending={pending}
              onCancel={() => setEditingService(null)}
              onSave={handleServiceSave}
            />
          )}
          <div className="service-management-list">
            {services.length ? (
              services.map((service) => (
                <article
                  className={`service-management-card ${service.status}`}
                  key={service.id}
                >
                  <div>
                    <span
                      className={`status ${service.status === "active" ? "confirmed" : "cancelled"}`}
                    >
                      {service.status === "active" ? "Ativo" : "Pausado"}
                    </span>
                    <h3>{service.title}</h3>
                    <p>{service.bio}</p>
                    <div className="booking-details">
                      <span>
                        <Clock3 size={14} />
                        {service.duration} min
                      </span>
                      <strong>{money(service.price)}</strong>
                    </div>
                  </div>
                  <div className="service-actions">
                    <button
                      type="button"
                      className="button outline"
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
                      className="button outline"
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
                      className="text-button danger"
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
              <div className="empty-inline">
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
