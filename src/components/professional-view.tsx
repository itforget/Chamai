"use client";

import { useState, useTransition } from "react";
import {
  BarChart3,
  CalendarDays,
  Check,
  CircleCheckBig,
  Clock3,
  Plus,
  Star,
  Timer,
  XCircle,
} from "lucide-react";
import {
  addDays,
  atMinute,
  localDate,
  money,
} from "@/modules/availability/engine";
import {
  registerProfessional,
  setDayBlock,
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
  pro?: Professional;
  bookings: Booking[];
  schedules: Schedule[];
  busy: BusyInterval[];
  neighborhoods: string[];
  serviceGroups: ServiceGroup[];
  viewer: Viewer | null;
  onAuth: () => void;
  onRefresh: () => void;
};

export function ProfessionalView({
  pro,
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
  const [serviceType, setServiceType] = useState<ServiceType>(
    () => serviceGroups[0]?.services[0]?.id || "",
  );
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const days = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const workdays = schedules
    .filter((schedule) => schedule.professionalId === pro?.id)
    .map((schedule) => schedule.weekday);
  const blocked = busy.some(
    (interval) =>
      interval.professionalId === pro?.id &&
      interval.start === atMinute(day, 0).toISOString() &&
      interval.end === atMinute(day, 1440).toISOString(),
  );
  const metrics = professionalMetrics(bookings);

  function toggleWeekday(weekday: number) {
    if (!pro) return;
    const next = workdays.includes(weekday)
      ? workdays.filter((item) => item !== weekday)
      : [...workdays, weekday];
    startTransition(async () => {
      try {
        const result = await setSchedule(next);
        if (!result.ok) {
          setMessage(result.message);
          return;
        }
        setMessage("Dias de atendimento atualizados.");
        onRefresh();
      } catch {
        setMessage("Não foi possível salvar a agenda.");
      }
    });
  }

  if (!viewer)
    return (
      <div className="empty-state">
        <CalendarDays size={36} />
        <h3>Sua agenda, com mais possibilidades.</h3>
        <p>Entre ou crie uma conta para oferecer seus serviços em Brasília.</p>
        <button className="button primary" onClick={onAuth}>
          Começar como profissional
        </button>
      </div>
    );

  if (!pro)
    return (
      <form
        className="onboarding stack"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          startTransition(async () => {
            try {
              const result = await registerProfessional({
                name: form.get("name"),
                serviceType: form.get("serviceType"),
                title: form.get("title"),
                bio: form.get("bio"),
                price: Math.round(Number(form.get("price")) * 100),
                duration: Number(form.get("duration")),
                neighborhoods: form.getAll("neighborhoods"),
              });
              setMessage(result.message);
              if (result.ok) onRefresh();
            } catch {
              setMessage("Não foi possível cadastrar. Tente novamente.");
            }
          });
        }}
      >
        <h2>Vamos apresentar seu trabalho?</h2>
        <p className="muted">
          Comece com um serviço de escopo e duração definidos. Sua agenda
          inicial será de segunda a sábado, das 8h às 18h, com 1h entre
          atendimentos.
        </p>
        <div className="form-grid">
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
        </div>
        <label>
          Nome do serviço
          <input
            name="title"
            required
            minLength={5}
            maxLength={100}
            placeholder="Ex.: Limpeza residencial de 4 horas"
          />
        </label>
        <label>
          O que está incluído?
          <textarea
            name="bio"
            required
            minLength={20}
            maxLength={1200}
            rows={4}
            placeholder="Descreva o serviço, limites e materiais necessários. Para elétrica e hidráulica, ofereça uma visita técnica."
          />
        </label>
        <div className="form-grid">
          <label>
            Valor informado (R$)
            <input
              type="number"
              name="price"
              required
              min={10}
              max={5000}
              step="0.01"
            />
          </label>
          <label>
            Duração
            <select name="duration">
              {Array.from({ length: 16 }, (_, index) => (index + 1) * 30).map(
                (duration) => (
                  <option key={duration} value={duration}>
                    {duration} minutos
                  </option>
                ),
              )}
            </select>
          </label>
        </div>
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
        <p className="small muted">
          O Chamaí divulga e organiza seus atendimentos. O pagamento é combinado
          diretamente com o cliente.
        </p>
        {message && (
          <p role="status" className="notice">
            {message}
          </p>
        )}
        <button className="button primary" disabled={pending}>
          Publicar meu serviço <Plus size={18} />
        </button>
      </form>
    );

  return (
    <div className="professional-layout">
      <aside className="schedule-panel stack">
        <div className="pro-panel-heading">
          <div className="avatar">{pro.initials}</div>
          <div>
            <h3>{pro.name}</h3>
            <p>Seu perfil profissional</p>
          </div>
        </div>
        <div className="pro-service">
          <strong>{pro.title}</strong>
          <span>Valor informado: {money(pro.price)} · pagamento direto</span>
        </div>
        <div>
          <h3>
            <Clock3 size={17} /> Sua semana de trabalho
          </h3>
          <p className="small muted">
            Das 8h às 18h · intervalo de {pro.buffer} min
          </p>
          <div className="weekdays">
            {days.map((label, index) => (
              <button
                key={label}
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
            Vai atender fora do Chamaí ou tirar uma folga? Reserve o dia na sua
            agenda.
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
            className="button outline"
            disabled={pending || !day}
            onClick={() => {
              startTransition(async () => {
                try {
                  const result = await setDayBlock(day, !blocked);
                  if (!result.ok) {
                    setMessage(result.message);
                    return;
                  }
                  setMessage(blocked ? "Dia liberado." : "Dia bloqueado.");
                  onRefresh();
                } catch {
                  setMessage("Não foi possível atualizar o bloqueio.");
                }
              });
            }}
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
                  avaliação média · {metrics.reviewsLast30Days}{" "}
                  {metrics.reviewsLast30Days === 1 ? "avaliação" : "avaliações"}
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
            <p>
              Indicadores baseados nos status e horários registrados no Chamaí.
            </p>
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
