"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  Heart,
  House,
  LogOut,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  UserRound,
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
import type {
  Category,
  MarketplaceData,
  Professional,
  ServiceType,
} from "@/modules/marketplace/types";
import { createClient } from "@/lib/supabase/client";
import { signOut } from "@/modules/accounts/actions";
import { CategoryIcon } from "./category-icon";
import { BookingDialog } from "./booking-dialog";
import { AuthDialog } from "./auth-dialog";
import { BookingsView } from "./bookings-view";
import { ProfessionalView } from "./professional-view";
import { Dialog } from "./dialog";
import { ServiceSelect } from "./service-select";

type SearchFilters = {
  category: Category | "all";
  serviceType: ServiceType | "all";
  neighborhood: string;
  day: string;
  time: string;
  query: string;
};

export function Marketplace({ initial }: { initial: MarketplaceData }) {
  const router = useRouter();
  const [view, setView] = useState<"explore" | "bookings" | "professional">(
    "explore",
  );
  const [filters, setFilters] = useState<SearchFilters>(() => ({
    category: "all",
    serviceType: "all",
    neighborhood: initial.neighborhoods[0] || "",
    day: addDays(localDate(), 1),
    time: "any",
    query: "",
  }));
  const [draft, setDraft] = useState(filters);
  const [sort, setSort] = useState("recommended");
  const [selected, setSelected] = useState<{
    pro: Professional;
    slot?: string;
  } | null>(null);
  const [auth, setAuth] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [filterPanel, setFilterPanel] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [searching, setSearching] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const bookings = initial.bookings;
  const schedules = initial.schedules;
  const professionals = initial.professionals;
  const busy = initial.busy;
  const serviceNames = useMemo(
    () =>
      new Map(
        initial.serviceGroups.flatMap((group) =>
          group.services.map((service) => [service.id, service.label]),
        ),
      ),
    [initial.serviceGroups],
  );
  const serviceCount = initial.serviceGroups.reduce(
    (total, group) => total + group.services.length,
    0,
  );
  const ownServices = professionals.filter(
    (professional) => professional.userId === initial.viewer?.id,
  );
  const isProfessionalAccount = initial.viewer?.accountType === "professional";
  const maximumPrice = Math.max(
    10,
    Math.ceil(
      Math.max(
        0,
        ...professionals.map((professional) => professional.price / 100),
      ) / 10,
    ) * 10,
  );
  const priceLimit = maxPrice ?? maximumPrice;
  const timeOptions = useMemo(
    () =>
      [
        ...new Set(
          professionals
            .filter(
              (professional) =>
                professional.neighborhoods.includes(draft.neighborhood) &&
                (draft.serviceType === "all" ||
                  professional.serviceType === draft.serviceType),
            )
            .flatMap((professional) =>
              availableSlots(professional, draft.day, schedules, busy).map(
                formatTime,
              ),
            ),
        ),
      ].sort(),
    [
      busy,
      draft.day,
      draft.neighborhood,
      draft.serviceType,
      professionals,
      schedules,
    ],
  );

  useEffect(() => {
    const client = createClient();
    if (!client) return;
    const channel = client
      .channel("marketplace-availability")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "busy_intervals" },
        () => router.refresh(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings" },
        () => router.refresh(),
      )
      .subscribe();
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      void client.removeChannel(channel);
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [router]);

  useEffect(() => {
    if (!accountOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node))
        setAccountOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [accountOpen]);

  const results = professionals
    .filter(
      (p) =>
        p.status === "active" &&
        p.neighborhoods.includes(filters.neighborhood) &&
        (filters.category === "all" || p.category === filters.category) &&
        (filters.serviceType === "all" ||
          p.serviceType === filters.serviceType) &&
        p.price <= priceLimit * 100 &&
        (!onlyFavorites || favorites.includes(p.id)) &&
        `${p.name} ${p.title} ${serviceNames.get(p.serviceType) || ""}`
          .toLocaleLowerCase("pt-BR")
          .includes(filters.query.toLocaleLowerCase("pt-BR")),
    )
    .map((pro) => ({
      pro,
      slots: availableSlots(pro, filters.day, schedules, busy).filter(
        (s) => filters.time === "any" || formatTime(s) === filters.time,
      ),
    }))
    .filter((p) => p.slots.length)
    .sort((a, b) =>
      sort === "price"
        ? a.pro.price - b.pro.price
        : sort === "earliest"
          ? a.slots[0].localeCompare(b.slots[0])
          : b.pro.rating - a.pro.rating,
    );
  const refresh = () => router.refresh();
  function explore() {
    setView("explore");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      <header className="header">
        <div className="header-inner">
          <button
            className="brand"
            aria-label="Chamaí, página inicial"
            onClick={explore}
          >
            <span className="brand-icon">
              <House size={24} strokeWidth={2.5} />
            </span>
            chama<span>í</span>
            <i />
          </button>
          <nav className="desktop-nav" aria-label="Navegação principal">
            <button
              className={view === "explore" ? "active" : ""}
              onClick={explore}
            >
              Encontrar serviços
            </button>
            {!isProfessionalAccount && (
              <button
                className={view === "bookings" ? "active" : ""}
                onClick={() => setView("bookings")}
              >
                Meus agendamentos
              </button>
            )}
            <button onClick={() => setHelp(true)}>Como funciona</button>
          </nav>
          <div className="header-actions">
            {!isProfessionalAccount && (
              <>
                <button
                  className={`pro-link ${view === "professional" ? "active" : ""}`}
                  onClick={() => setView("professional")}
                >
                  Sou profissional <ArrowRight size={15} />
                </button>
                <span className="header-divider" />
              </>
            )}
            {initial.viewer ? (
              <div className="account-menu-wrap" ref={accountMenuRef}>
                <button
                  className="account-button"
                  aria-label={`Abrir menu da conta de ${initial.viewer.name}`}
                  aria-controls="account-menu-popover"
                  aria-haspopup="menu"
                  aria-expanded={accountOpen}
                  onClick={() => setAccountOpen((open) => !open)}
                >
                  <UserRound size={17} />
                  <span>{initial.viewer.name.split(" ")[0]}</span>
                  <ChevronDown className="account-chevron" size={14} />
                </button>
                {accountOpen && (
                  <div
                    className="account-popover"
                    id="account-menu-popover"
                    role="menu"
                  >
                    <div className="account-summary">
                      <strong>{initial.viewer.name}</strong>
                      <span>{initial.viewer.email}</span>
                    </div>
                    {!isProfessionalAccount && (
                      <button
                        role="menuitem"
                        onClick={() => {
                          setView("bookings");
                          setAccountOpen(false);
                        }}
                      >
                        <CalendarCheck2 size={16} />
                        Meus agendamentos
                      </button>
                    )}
                    <button
                      role="menuitem"
                      onClick={() => {
                        setView("professional");
                        setAccountOpen(false);
                      }}
                    >
                      <Sparkles size={16} />
                      Painel profissional
                    </button>
                    <span className="account-menu-divider" />
                    <button
                      className="account-signout"
                      role="menuitem"
                      onClick={async () => {
                        setAccountOpen(false);
                        await signOut();
                        router.refresh();
                      }}
                    >
                      <LogOut size={16} />
                      Sair da conta
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                className="account-button"
                aria-label="Entrar na conta"
                onClick={() => setAuth(true)}
              >
                <UserRound size={17} />
                <span>Entrar</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main id="main-content">
        {initial.error && (
          <div className="page-shell">
            <div className="notice error-notice" role="alert">
              {initial.error}
              <button className="text-button" onClick={refresh}>
                Tentar novamente
              </button>
            </div>
          </div>
        )}
        {view === "explore" ? (
          <>
            <section className="hero">
              <div className="hero-inner">
                <div className="hero-copy">
                  <span className="eyebrow">
                    <span /> MAIS TEMPO PARA O QUE IMPORTA
                  </span>
                  <h1>
                    Sua casa em boas mãos.
                    <br />
                    <span>Seu tempo de volta.</span>
                  </h1>
                  <p>
                    Encontre o profissional certo, no horário que você precisa.
                    <br className="desktop-break" /> Serviços em casa, sem
                    complicar a sua vida.
                  </p>
                  <div className="hero-benefits">
                    <span>
                      <CalendarCheck2 size={17} />
                      Horários disponíveis
                    </span>
                    <span>
                      <ShieldCheck size={17} />
                      Preço antes de agendar
                    </span>
                  </div>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="art-orbit orbit-one" />
                  <div className="art-orbit orbit-two" />
                  <div className="art-leaf leaf-one" />
                  <div className="art-leaf leaf-two" />
                  <div className="house-art">
                    <div className="house-roof" />
                    <div className="house-body">
                      <div className="house-window">
                        <span />
                        <span />
                        <span />
                        <span />
                      </div>
                      <div className="house-door" />
                      <div className="plant">
                        <i />
                        <i />
                        <i />
                        <b />
                      </div>
                    </div>
                  </div>
                  <div className="floating-card card-check">
                    <span>
                      <Check size={19} />
                    </span>
                    <div>
                      <strong>Tá na agenda!</strong>
                      <small>Mais tranquilidade para você</small>
                    </div>
                  </div>
                  <div className="floating-card card-star">
                    <Star size={18} fill="currentColor" />
                    <strong>Cuidado em cada detalhe</strong>
                  </div>
                  <Sparkles className="art-sparkle" size={30} />
                  <div className="art-dot" />
                </div>
              </div>
              <form
                className="search-bar"
                onSubmit={(e) => {
                  e.preventDefault();
                  setFilters(draft);
                  setSearching(true);
                  router.refresh();
                  window.setTimeout(() => setSearching(false), 500);
                  document
                    .getElementById("results")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              >
                <label className="search-field service-field">
                  <Search size={20} />
                  <span>
                    <span className="field-caption">DO QUE VOCÊ PRECISA?</span>
                    <ServiceSelect
                      aria-label="Tipo de serviço"
                      includeAll
                      serviceGroups={initial.serviceGroups}
                      value={draft.serviceType}
                      onValueChange={(serviceType) =>
                        setDraft({
                          ...draft,
                          category: "all",
                          serviceType,
                          time: "any",
                        })
                      }
                    />
                  </span>
                </label>
                <label className="search-field">
                  <MapPin size={20} />
                  <span>
                    <span className="field-caption">ONDE?</span>
                    <select
                      aria-label="Região Administrativa do atendimento"
                      value={draft.neighborhood}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          neighborhood: e.target.value,
                          time: "any",
                        })
                      }
                    >
                      {initial.neighborhoods.map((neighborhood) => (
                        <option key={neighborhood}>{neighborhood}</option>
                      ))}
                    </select>
                  </span>
                </label>
                <label className="search-field">
                  <CalendarDays size={20} />
                  <span>
                    <span className="field-caption">QUAL DIA?</span>
                    <input
                      aria-label="Data do atendimento"
                      type="date"
                      value={draft.day}
                      required
                      min={localDate()}
                      max={addDays(localDate(), 60)}
                      onChange={(e) =>
                        setDraft({ ...draft, day: e.target.value, time: "any" })
                      }
                    />
                  </span>
                </label>
                <label className="search-field time-field">
                  <Clock3 size={20} />
                  <span>
                    <span className="field-caption">HORÁRIO</span>
                    <select
                      aria-label="Horário desejado"
                      value={draft.time}
                      onChange={(e) =>
                        setDraft({ ...draft, time: e.target.value })
                      }
                    >
                      <option value="any">Qualquer horário</option>
                      {timeOptions.map((time) => (
                        <option key={time}>{time}</option>
                      ))}
                    </select>
                  </span>
                </label>
                <button
                  className="button primary search-submit"
                  disabled={searching}
                >
                  <Search size={19} />
                  {searching ? "Buscando…" : "Buscar"}
                </button>
              </form>
            </section>
            <div className="page-shell">
              <section
                className="category-section"
                aria-label="Categorias de serviços"
              >
                <div className="section-heading">
                  <div>
                    <h2>Um cuidado para cada necessidade</h2>
                    <p className="section-note">
                      {serviceCount} serviços em todas as{" "}
                      {initial.neighborhoods.length} Regiões Administrativas do
                      DF
                    </p>
                  </div>
                  <button
                    className="text-button"
                    onClick={() => {
                      setFilters({
                        ...filters,
                        category: "all",
                        serviceType: "all",
                      });
                      setDraft({
                        ...draft,
                        category: "all",
                        serviceType: "all",
                      });
                    }}
                  >
                    Ver todos <ArrowRight size={16} />
                  </button>
                </div>
                <div className="category-grid">
                  {initial.categories.map((category) => (
                    <button
                      className={`category-tile ${filters.category === category.id ? "selected" : ""}`}
                      aria-pressed={filters.category === category.id}
                      key={category.id}
                      onClick={() => {
                        const selectedCategory =
                          filters.category === category.id
                            ? "all"
                            : category.id;
                        setFilters({
                          ...filters,
                          category: selectedCategory,
                          serviceType: "all",
                        });
                        setDraft({
                          ...draft,
                          category: selectedCategory,
                          serviceType: "all",
                        });
                      }}
                    >
                      <span className={`category-illustration ${category.id}`}>
                        <CategoryIcon category={category.id} size={29} />
                      </span>
                      <strong>{category.label}</strong>
                      <ArrowRight size={14} />
                    </button>
                  ))}
                </div>
              </section>
              <section className="results-section" id="results">
                <div className="results-heading">
                  <div>
                    <span className="eyebrow location-eyebrow">
                      <MapPin size={13} /> BRASÍLIA, DF
                    </span>
                    <h2>Gente boa, perto de você.</h2>
                    <p>
                      {results.length}{" "}
                      {results.length === 1
                        ? "profissional disponível"
                        : "profissionais disponíveis"}{" "}
                      em <strong>{filters.neighborhood}</strong> ·{" "}
                      {formatDay(filters.day)}
                      {filters.time !== "any" && ` às ${filters.time}`}
                    </p>
                  </div>
                  <div className="result-controls">
                    <button
                      className={`button outline filter-button ${filterPanel ? "active" : ""}`}
                      onClick={() => setFilterPanel(!filterPanel)}
                      aria-expanded={filterPanel}
                    >
                      <SlidersHorizontal size={16} />
                      Filtros
                      {(maxPrice !== null ||
                        onlyFavorites ||
                        filters.query) && <span className="filter-dot" />}
                    </button>
                    <label className="sort-control">
                      <span className="sr-only">Ordenar profissionais</span>
                      <select
                        value={sort}
                        onChange={(e) => setSort(e.target.value)}
                      >
                        <option value="recommended">Melhor avaliação</option>
                        <option value="price">Menor preço</option>
                        <option value="earliest">Primeiro horário</option>
                      </select>
                      <ChevronDown size={14} />
                    </label>
                  </div>
                </div>
                {filterPanel && (
                  <div className="filter-panel">
                    <label>
                      Buscar pelo nome ou serviço
                      <input
                        placeholder="Nome ou tipo de serviço"
                        value={filters.query}
                        onChange={(e) => {
                          setFilters({ ...filters, query: e.target.value });
                          setDraft({ ...draft, query: e.target.value });
                        }}
                      />
                    </label>
                    <label>
                      Até {money(priceLimit * 100)} por serviço
                      <input
                        type="range"
                        min={10}
                        max={maximumPrice}
                        step={10}
                        value={priceLimit}
                        onChange={(e) => setMaxPrice(Number(e.target.value))}
                      />
                    </label>
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={onlyFavorites}
                        onChange={(e) => setOnlyFavorites(e.target.checked)}
                      />
                      Somente favoritos desta visita
                    </label>
                    <button
                      className="text-button"
                      onClick={() => {
                        setMaxPrice(null);
                        setOnlyFavorites(false);
                        setFilters({ ...filters, query: "" });
                        setDraft({ ...draft, query: "" });
                      }}
                    >
                      Limpar filtros
                    </button>
                  </div>
                )}
                {results.length ? (
                  <div className="professional-grid">
                    {results.map(({ pro, slots }) => (
                      <article className="professional-card" key={pro.id}>
                        <div className="card-top">
                          <div className="avatar large">
                            {pro.initials}
                            <span className="avatar-symbol">
                              <CategoryIcon category={pro.category} size={13} />
                            </span>
                          </div>
                          <span className="available-badge">
                            <span />
                            Disponível
                          </span>
                          <button
                            className={`favorite-button ${favorites.includes(pro.id) ? "saved" : ""}`}
                            aria-label={`${favorites.includes(pro.id) ? "Remover" : "Adicionar"} ${pro.name} ${favorites.includes(pro.id) ? "dos" : "aos"} favoritos`}
                            aria-pressed={favorites.includes(pro.id)}
                            onClick={() =>
                              setFavorites(
                                favorites.includes(pro.id)
                                  ? favorites.filter((id) => id !== pro.id)
                                  : [...favorites, pro.id],
                              )
                            }
                          >
                            <Heart
                              size={19}
                              fill={
                                favorites.includes(pro.id)
                                  ? "currentColor"
                                  : "none"
                              }
                            />
                          </button>
                        </div>
                        <h3>{pro.name}</h3>
                        <p className="service-kind">
                          {serviceNames.get(pro.serviceType)}
                        </p>
                        <p className="professional-title">
                          {pro.title.split(" · ")[0]}
                        </p>
                        <div className="pro-meta">
                          <span className="rating">
                            <Star size={14} fill="currentColor" />
                            {pro.reviewCount ? pro.rating.toFixed(1) : "Novo"}
                            <span className="muted">
                              {pro.reviewCount
                                ? `(${pro.reviewCount} avaliações)`
                                : "no Chamaí"}
                            </span>
                          </span>
                          <span>
                            <MapPin size={13} />
                            {filters.neighborhood}
                          </span>
                        </div>
                        <div className="card-divider" />
                        <div className="availability-label">
                          <Clock3 size={14} />
                          <span>
                            Horários em{" "}
                            {new Date(
                              `${filters.day}T12:00:00-03:00`,
                            ).toLocaleDateString("pt-BR", {
                              day: "2-digit",
                              month: "2-digit",
                            })}
                          </span>
                        </div>
                        <div className="slots">
                          {slots.slice(0, 3).map((s) => (
                            <button
                              className="slot"
                              key={s}
                              onClick={() => setSelected({ pro, slot: s })}
                            >
                              {formatTime(s)}
                            </button>
                          ))}
                          {slots.length > 3 && (
                            <button
                              className="slot more-slots"
                              onClick={() => setSelected({ pro })}
                            >
                              +{slots.length - 3}
                            </button>
                          )}
                        </div>
                        <div className="card-bottom">
                          <div>
                            <strong>{money(pro.price)}</strong>
                            <span> / {durationLabel(pro.duration)}</span>
                          </div>
                          <button
                            className="book-button"
                            onClick={() => setSelected({ pro })}
                          >
                            Ver e agendar <ArrowRight size={15} />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">
                    <Search size={36} />
                    <h3>Nenhum horário por aqui, ainda.</h3>
                    <p>
                      Experimente outra data, Região Administrativa ou serviço.
                      Novos profissionais poderão aparecer conforme o Chamaí
                      crescer.
                    </p>
                    <button
                      className="button outline"
                      onClick={() => {
                        const next = {
                          ...filters,
                          category: "all" as const,
                          serviceType: "all" as const,
                          day: addDays(filters.day, 1),
                          time: "any",
                          query: "",
                        };
                        setFilters(next);
                        setDraft(next);
                        setMaxPrice(null);
                        setOnlyFavorites(false);
                      }}
                    >
                      Tentar no dia seguinte <ArrowRight size={16} />
                    </button>
                  </div>
                )}
              </section>
              <section className="how-strip">
                <div className="how-intro">
                  <span className="eyebrow">SIMPLES ASSIM</span>
                  <h2>
                    Precisou?
                    <br />
                    Chamaí.
                  </h2>
                </div>
                <div className="how-step">
                  <span>01</span>
                  <div>
                    <h3>Encontre seu profissional</h3>
                    <p>Escolha o serviço e a região.</p>
                  </div>
                </div>
                <ArrowRight className="step-arrow" size={19} />
                <div className="how-step">
                  <span>02</span>
                  <div>
                    <h3>Reserve seu horário</h3>
                    <p>Veja a agenda e confirme.</p>
                  </div>
                </div>
                <ArrowRight className="step-arrow" size={19} />
                <div className="how-step">
                  <span>03</span>
                  <div>
                    <h3>Deixe o cuidado com a gente</h3>
                    <p>Acompanhe e depois avalie.</p>
                  </div>
                </div>
              </section>
              <section className="professional-cta">
                <div className="cta-icon">
                  <House size={28} />
                  <Sparkles size={16} />
                </div>
                <div>
                  <h2>Seu talento merece uma agenda cheia.</h2>
                  <p>
                    Ofereça seus serviços e conecte-se a novos clientes em
                    Brasília.
                  </p>
                </div>
                <button
                  className="button outline"
                  onClick={() => setView("professional")}
                >
                  Quero ser profissional <ArrowRight size={17} />
                </button>
              </section>
            </div>
          </>
        ) : (
          <div className="page-shell inner-page">
            <div className="page-title">
              <span className="eyebrow">
                {view === "bookings"
                  ? "TUDO NO SEU TEMPO"
                  : "SEU TRABALHO, SUA AGENDA"}
              </span>
              <h1>
                {view === "bookings"
                  ? "Meus agendamentos"
                  : "Painel do profissional"}
              </h1>
              <p>
                {view === "bookings"
                  ? "Seus próximos cuidados e o histórico de cada atendimento."
                  : "Gerencie sua disponibilidade, acompanhe os clientes e veja seu desempenho."}
              </p>
            </div>
            {view === "bookings" ? (
              !initial.viewer ? (
                <div className="empty-state">
                  <UserRound size={36} />
                  <h3>Seus cuidados em um só lugar.</h3>
                  <p>Entre na sua conta para ver seus agendamentos.</p>
                  <button
                    className="button primary"
                    onClick={() => setAuth(true)}
                  >
                    Entrar na minha conta
                  </button>
                </div>
              ) : (
                <BookingsView
                  bookings={bookings.filter(
                    (b) => b.customerId === initial.viewer?.id,
                  )}
                  onExplore={explore}
                  onRefresh={refresh}
                />
              )
            ) : (
              <ProfessionalView
                services={ownServices}
                bookings={bookings.filter(
                  (b) => b.professionalId === initial.viewer?.professionalId,
                )}
                schedules={schedules}
                busy={busy}
                neighborhoods={initial.neighborhoods}
                serviceGroups={initial.serviceGroups}
                viewer={initial.viewer}
                onAuth={() => setAuth(true)}
                onRefresh={refresh}
              />
            )}
          </div>
        )}
      </main>
      <footer className="footer">
        <div className="page-shell footer-inner">
          <div>
            <button className="brand footer-brand" onClick={explore}>
              <span className="brand-icon">
                <House size={19} />
              </span>
              chama<span>í</span>
              <i />
            </button>
            <p>Cuidado que chega até você.</p>
          </div>
          <span>Feito com carinho para Brasília–DF.</span>
          <button className="text-button" onClick={() => setHelp(true)}>
            Sobre o Chamaí <ArrowRight size={14} />
          </button>
        </div>
      </footer>
      <nav className="mobile-nav" aria-label="Navegação no celular">
        <button
          className={view === "explore" ? "active" : ""}
          onClick={explore}
        >
          <Search size={21} />
          Explorar
        </button>
        {!isProfessionalAccount && (
          <button
            className={view === "bookings" ? "active" : ""}
            onClick={() => setView("bookings")}
          >
            <CalendarDays size={21} />
            Agenda
          </button>
        )}
        <button
          className={view === "professional" ? "active" : ""}
          onClick={() => setView("professional")}
        >
          <UserRound size={21} />
          Profissional
        </button>
      </nav>
      {selected && !auth && (
        <BookingDialog
          key={selected.pro.id}
          professional={selected.pro}
          initialDay={filters.day}
          initialSlot={selected.slot}
          neighborhood={filters.neighborhood}
          schedules={schedules}
          busy={busy}
          viewer={initial.viewer}
          onClose={() => setSelected(null)}
          onAuth={() => setAuth(true)}
          onBooked={() => {
            setSelected(null);
            setView("bookings");
            router.refresh();
          }}
        />
      )}
      {auth && (
        <AuthDialog
          onClose={() => setAuth(false)}
          onSuccess={() => {
            setAuth(false);
            router.refresh();
          }}
        />
      )}
      {help && (
        <Dialog
          title="Precisou de uma mão? Chamaí."
          onClose={() => setHelp(false)}
        >
          <div className="dialog-body stack">
            <p>
              O Chamaí conecta moradores de Brasília a profissionais que atendem
              em casa.
            </p>
            <ol className="help-list">
              <li>
                <strong>Busque</strong> pelo serviço, região, dia e horário.
              </li>
              <li>
                <strong>Escolha</strong> um profissional e confira o que está
                incluído.
              </li>
              <li>
                <strong>Agende</strong> informando o endereço do atendimento.
              </li>
              <li>
                <strong>Acompanhe</strong> o status na sua agenda e avalie após
                a conclusão.
              </li>
            </ol>
            <div className="notice">
              <ShieldCheck size={22} />
              <p>
                O preço mostrado é do serviço descrito. Nesta versão, o
                pagamento é combinado diretamente com o profissional.
              </p>
            </div>
            <p className="muted">
              Os profissionais cadastram seus próprios serviços e agendas. O
              Chamaí ainda não oferece verificação de documentos nem pagamento
              online.
            </p>
            <button
              className="button primary"
              onClick={() => {
                setHelp(false);
                explore();
              }}
            >
              Encontrar meu próximo cuidado <ArrowDown size={17} />
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
