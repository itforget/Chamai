import { useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  Clock3,
  LoaderCircle,
  MapPin,
  Search,
} from "lucide-react";
import { addDays, formatDay } from "@/modules/availability/engine";
import type { ServiceGroup, ServiceType } from "@/modules/marketplace/types";
import { ServiceSelect } from "./service-select";

type SearchDraft = {
  serviceType: ServiceType | "all";
  neighborhood: string;
  day: string;
  time: string;
};

export function MarketplaceSearch({
  value,
  defaultDay,
  serviceGroups,
  neighborhoods,
  timeOptions,
  searching,
  onChange,
  onSearch,
}: {
  value: SearchDraft;
  defaultDay: string;
  serviceGroups: ServiceGroup[];
  neighborhoods: string[];
  timeOptions: string[];
  searching: boolean;
  onChange: (value: SearchDraft) => void;
  onSearch: () => void;
}) {
  const [dateFiltersOpen, setDateFiltersOpen] = useState(
    () => value.day !== defaultDay || value.time !== "any",
  );
  const [dateError, setDateError] = useState("");
  const fieldClassName =
    "min-h-12 w-full min-w-0 rounded-xl border border-line bg-paper px-3 py-3 text-base text-ink transition-colors hover:border-forest-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-3 focus-visible:ring-offset-2";

  return (
    <form
      className="relative z-20 mt-6 rounded-2xl border border-line bg-paper p-4 text-ink shadow-card sm:mt-8 sm:p-5 lg:mt-10"
      aria-label="Encontrar serviços"
      aria-busy={searching}
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch();
      }}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] md:items-end">
        <label className="grid min-w-0 gap-2" htmlFor="search-service">
          <span className="flex items-center gap-2 text-sm font-bold">
            <Search aria-hidden="true" size={17} className="text-forest-3" />
            Do que você precisa?
          </span>
          <div className="relative">
            <ServiceSelect
              id="search-service"
              name="service"
              includeAll
              serviceGroups={serviceGroups}
              value={value.serviceType}
              className="min-h-12 appearance-none rounded-xl text-base focus-visible:ring-2 focus-visible:ring-forest-3 focus-visible:ring-offset-2"
              onValueChange={(serviceType) =>
                onChange({ ...value, serviceType, time: "any" })
              }
            />
            <ChevronDown
              aria-hidden="true"
              size={17}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-forest-3"
            />
          </div>
        </label>
        <label className="grid min-w-0 gap-2" htmlFor="search-neighborhood">
          <span className="flex items-center gap-2 text-sm font-bold">
            <MapPin aria-hidden="true" size={17} className="text-forest-3" />
            Em qual região?
          </span>
          <select
            id="search-neighborhood"
            name="neighborhood"
            className={fieldClassName}
            value={value.neighborhood}
            onChange={(event) =>
              onChange({
                ...value,
                neighborhood: event.target.value,
                time: "any",
              })
            }
          >
            <option value="all">Todas as regiões do DF</option>
            {neighborhoods.map((neighborhood) => (
              <option key={neighborhood} value={neighborhood}>
                {neighborhood}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-coral px-7 py-3 font-bold text-ink transition-colors hover:bg-[#f58c6c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
          disabled={searching}
        >
          {searching ? (
            <LoaderCircle
              aria-hidden="true"
              size={19}
              className="motion-safe:animate-spin"
            />
          ) : (
            <Search aria-hidden="true" size={19} />
          )}
          {searching ? (
            "Buscando…"
          ) : (
            <>
              <span className="sm:hidden">Buscar profissionais</span>
              <span className="hidden sm:inline">Encontrar profissionais</span>
            </>
          )}
        </button>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line pt-3">
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-bold text-forest transition-colors hover:text-coral-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-3 focus-visible:ring-offset-2"
          aria-expanded={dateFiltersOpen}
          aria-controls="search-date-filters"
          onClick={() => setDateFiltersOpen((open) => !open)}
        >
          <CalendarDays aria-hidden="true" size={17} />
          <span className="sm:hidden">
            {dateFiltersOpen ? "Fechar filtros" : "Data e horário"}
          </span>
          <span className="hidden sm:inline">
            {dateFiltersOpen
              ? "Fechar data e horário"
              : "Escolher data e horário"}
          </span>
          <ChevronDown
            aria-hidden="true"
            size={15}
            className={`transition-transform motion-reduce:transition-none ${dateFiltersOpen ? "rotate-180" : ""}`}
          />
        </button>
        <p className="text-xs text-copy sm:text-sm">
          <span className="sm:hidden">
            {new Intl.DateTimeFormat("pt-BR", {
              timeZone: "America/Sao_Paulo",
              day: "2-digit",
              month: "2-digit",
            }).format(new Date(`${value.day}T12:00:00-03:00`))}
          </span>
          <span className="hidden sm:inline">{formatDay(value.day)}</span>
          {value.time !== "any" ? ` às ${value.time}` : " · qualquer horário"}
        </p>
      </div>
      <div id="search-date-filters" hidden={!dateFiltersOpen}>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="grid min-w-0 gap-2" htmlFor="search-day">
            <span className="flex items-center gap-2 text-sm font-bold">
              <CalendarDays aria-hidden="true" size={17} />
              Qual dia?
            </span>
            <input
              id="search-day"
              name="day"
              className={fieldClassName}
              type="date"
              value={value.day}
              required
              aria-invalid={dateError ? true : undefined}
              aria-describedby={dateError ? "search-day-error" : undefined}
              min={addDays(defaultDay, -1)}
              max={addDays(defaultDay, 59)}
              onInvalid={(event) => {
                event.preventDefault();
                const input = event.currentTarget;
                setDateFiltersOpen(true);
                setDateError(
                  "Escolha uma data de hoje até os próximos 60 dias.",
                );
                window.requestAnimationFrame(() => input.focus());
              }}
              onChange={(event) => {
                if (event.target.value) {
                  setDateError("");
                  onChange({ ...value, day: event.target.value, time: "any" });
                }
              }}
            />
            {dateError && (
              <span
                id="search-day-error"
                role="alert"
                className="text-sm text-[#9c422c]"
              >
                {dateError}
              </span>
            )}
          </label>
          <label className="grid min-w-0 gap-2" htmlFor="search-time">
            <span className="flex items-center gap-2 text-sm font-bold">
              <Clock3 aria-hidden="true" size={17} />
              Qual horário?
            </span>
            <select
              id="search-time"
              name="time"
              className={fieldClassName}
              value={value.time}
              onChange={(event) =>
                onChange({ ...value, time: event.target.value })
              }
            >
              <option value="any">Qualquer horário</option>
              {[
                ...new Set([
                  ...timeOptions,
                  ...(value.time !== "any" ? [value.time] : []),
                ]),
              ]
                .sort()
                .map((time) => (
                  <option key={time} value={time}>
                    {time}
                  </option>
                ))}
            </select>
          </label>
        </div>
      </div>
    </form>
  );
}
