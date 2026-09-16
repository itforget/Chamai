"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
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
  LogOut,
  MapPin,
  Pencil,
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
import { useCurrentTime } from "@/modules/availability/use-current-time";
import { signOut } from "@/modules/accounts/actions";
import { toggleCustomerFavorite } from "@/modules/bookings/actions";
import { CategoryIcon } from "./category-icon";
import { BookingDialog } from "./booking-dialog";
import { AuthDialog } from "./auth-dialog";
import { BookingsView } from "./bookings-view";
import { ProfessionalView } from "./professional-view";
import { Dialog } from "./dialog";
import { ServiceSelect } from "./service-select";
import { ProfessionalRegistrationDialog } from "./professional-registration-dialog";
import { ProfessionalProfileDialog } from "./professional-profile-dialog";

type SearchFilters = {
  category: Category | "all";
  serviceType: ServiceType | "all";
  neighborhood: string;
  day: string;
  time: string;
  query: string;
};

type MarketplaceView = "explore" | "bookings" | "professional";
type MarketplaceUrlState = {
  view: MarketplaceView;
  filters: SearchFilters;
  sort: "recommended" | "price" | "earliest";
  maxPrice: number | null;
  filterPanel: boolean;
};

export function Marketplace({
  initial,
  initialSearch,
  defaultDay,
}: {
  initial: MarketplaceData;
  initialSearch: string;
  defaultDay: string;
}) {
  const router = useRouter();
  const now = useCurrentTime();
  const readUrlState = useCallback(
    (search: string): MarketplaceUrlState => {
      const defaults: SearchFilters = {
        category: "all",
        serviceType: "all",
        neighborhood: "all",
        day: defaultDay,
        time: "any",
        query: "",
      };
      const params = new URLSearchParams(search);
      const category = params.get("category");
      const serviceType = params.get("service");
      const neighborhood = params.get("neighborhood");
      const day = params.get("day");
      const time = params.get("time");
      const query = params.get("q") || "";
      const view = params.get("view");
      const sort = params.get("sort");
      const maxPrice = Number(params.get("maxPrice"));

      const filters: SearchFilters = {
        category: initial.categories.some((item) => item.id === category)
          ? (category as Category)
          : defaults.category,
        serviceType: initial.serviceGroups
          .flatMap((group) => group.services)
          .some((item) => item.id === serviceType)
          ? (serviceType as ServiceType)
          : defaults.serviceType,
        neighborhood: initial.neighborhoods.includes(neighborhood || "")
          ? neighborhood || "all"
          : defaults.neighborhood,
        day: day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : defaults.day,
        time: time && /^\d{2}:\d{2}$/.test(time) ? time : defaults.time,
        query,
      };

      return {
        view: view === "bookings" || view === "professional" ? view : "explore",
        filters,
        sort: sort === "price" || sort === "earliest" ? sort : "recommended",
        maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : null,
        filterPanel:
          params.get("filters") === "1" || Boolean(query) || maxPrice > 0,
      };
    },
    [
      defaultDay,
      initial.categories,
      initial.neighborhoods,
      initial.serviceGroups,
    ],
  );
  const [initialUrlState] = useState(() => readUrlState(initialSearch));
  const [view, setView] = useState<MarketplaceView>(initialUrlState.view);
  const [filters, setFilters] = useState<SearchFilters>(
    initialUrlState.filters,
  );
  const [draft, setDraft] = useState(initialUrlState.filters);
  const [sort, setSort] = useState<MarketplaceUrlState["sort"]>(
    initialUrlState.sort,
  );
  const [selected, setSelected] = useState<{
    pro: Professional;
    slot?: string;
    rescheduleBookingId?: string;
  } | null>(null);
  const [auth, setAuth] = useState(false);
  const [authForProfessional, setAuthForProfessional] = useState(false);
  const [professionalRegistration, setProfessionalRegistration] =
    useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [help, setHelp] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | null>(
    initialUrlState.maxPrice,
  );
  const [filterPanel, setFilterPanel] = useState(initialUrlState.filterPanel);
  const [favorites, setFavorites] = useState<string[]>(initial.favoriteIds);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [galleryProfessional, setGalleryProfessional] =
    useState<Professional | null>(null);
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
  const hasProfessionalProfile = Boolean(initial.viewer?.professionalId);

  const buildMarketplaceUrl = useCallback((state: MarketplaceUrlState) => {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    [
      "view",
      "category",
      "service",
      "neighborhood",
      "day",
      "time",
      "q",
      "sort",
      "maxPrice",
      "filters",
    ].forEach((key) => params.delete(key));

    if (state.view !== "explore") params.set("view", state.view);
    if (state.filters.category !== "all")
      params.set("category", state.filters.category);
    if (state.filters.serviceType !== "all")
      params.set("service", state.filters.serviceType);
    if (state.filters.neighborhood !== "all")
      params.set("neighborhood", state.filters.neighborhood);
    if (state.filters.day !== addDays(localDate(), 1))
      params.set("day", state.filters.day);
    if (state.filters.time !== "any") params.set("time", state.filters.time);
    if (state.filters.query) params.set("q", state.filters.query);
    if (state.sort !== "recommended") params.set("sort", state.sort);
    if (state.maxPrice !== null) params.set("maxPrice", String(state.maxPrice));
    if (state.filterPanel) params.set("filters", "1");
    return `${url.pathname}${url.search}${url.hash}`;
  }, []);

  function openProfessional() {
    if (hasProfessionalProfile) navigate("professional");
    else setProfessionalRegistration(true);
  }

  function openAuth() {
    setAuthForProfessional(false);
    setAuth(true);
  }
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
                (draft.neighborhood === "all" ||
                  professional.neighborhoods.includes(draft.neighborhood)) &&
                (draft.serviceType === "all" ||
                  professional.serviceType === draft.serviceType) &&
                professional.duration !== 480,
            )
            .flatMap((professional) =>
              availableSlots(professional, draft.day, schedules, busy, now).map(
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
      now,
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
    const params = new URLSearchParams(window.location.search);
    if (params.get("professional") !== "1" || !initial.viewer) return;
    params.delete("professional");
    const search = params.toString();
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}${search ? `?${search}` : ""}`,
    );
    const timeout = window.setTimeout(() => {
      if (hasProfessionalProfile) setView("professional");
      else setProfessionalRegistration(true);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [hasProfessionalProfile, initial.viewer]);

  useEffect(() => {
    const nextUrl = buildMarketplaceUrl({
      view,
      filters,
      sort,
      maxPrice,
      filterPanel,
    });
    if (
      `${window.location.pathname}${window.location.search}${window.location.hash}` !==
      nextUrl
    )
      window.history.replaceState({}, "", nextUrl);
  }, [buildMarketplaceUrl, filterPanel, filters, maxPrice, sort, view]);

  useEffect(() => {
    const restoreUrlState = () => {
      const next = readUrlState(window.location.search);
      setView(next.view);
      setFilters(next.filters);
      setDraft(next.filters);
      setSort(next.sort);
      setMaxPrice(next.maxPrice);
      setFilterPanel(next.filterPanel);
    };
    window.addEventListener("popstate", restoreUrlState);
    return () => window.removeEventListener("popstate", restoreUrlState);
  }, [readUrlState]);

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
        (filters.neighborhood === "all" ||
          p.neighborhoods.includes(filters.neighborhood)) &&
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
      slots: availableSlots(pro, filters.day, schedules, busy, now).filter(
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

  function toggleFavorite(serviceId: string) {
    if (!initial.viewer) {
      openAuth();
      return;
    }
    const wasFavorite = favorites.includes(serviceId);
    setFavorites((current) =>
      wasFavorite
        ? current.filter((id) => id !== serviceId)
        : [...current, serviceId],
    );
    void toggleCustomerFavorite(serviceId).then((result) => {
      if (!result.ok) {
        setFavorites((current) =>
          wasFavorite
            ? current.includes(serviceId)
              ? current
              : [...current, serviceId]
            : current.filter((id) => id !== serviceId),
        );
        return;
      }
      router.refresh();
    });
  }
  function navigate(nextView: MarketplaceView) {
    const nextUrl = buildMarketplaceUrl({
      view: nextView,
      filters,
      sort,
      maxPrice,
      filterPanel,
    });
    if (
      `${window.location.pathname}${window.location.search}${window.location.hash}` !==
      nextUrl
    )
      window.history.pushState({}, "", nextUrl);
    setView(nextView);
    setAccountOpen(false);
  }

  function explore() {
    navigate("explore");
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }

  function showCategory(category: Category | "all") {
    setFilters((current) => ({
      ...current,
      category,
      serviceType: "all",
    }));
    setDraft((current) => ({
      ...current,
      category,
      serviceType: "all",
    }));
    setFilterPanel(false);
    window.requestAnimationFrame(() => {
      const resultsSection = document.getElementById("results");
      resultsSection?.focus({ preventScroll: true });
      resultsSection?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-18.5 w-[min(1180px,calc(100%-40px))] items-center justify-between gap-2 sm:gap-5">
          <button
            className="inline-flex items-center border-0 bg-transparent"
            aria-label="Chamaí, página inicial"
            onClick={explore}
          >
            <Image
              src="/chamai_logo_color_vectorized.svg"
              alt="Chamaí"
              width={2172}
              height={724}
              priority
              className="h-7 w-auto sm:h-9"
            />
          </button>
          <nav
            className="hidden items-center gap-7 lg:flex"
            aria-label="Navegação principal"
          >
            <button
              className={`border-b-2 px-1 py-3 text-sm font-bold ${view === "explore" ? "border-coral text-coral-dark" : "border-transparent text-forest"}`}
              onClick={explore}
              aria-current={view === "explore" ? "page" : undefined}
            >
              Encontrar serviços
            </button>
            <button
              className={`border-b-2 px-1 py-3 text-sm font-bold ${view === "bookings" ? "border-coral text-coral-dark" : "border-transparent text-forest"}`}
              onClick={() => navigate("bookings")}
              aria-current={view === "bookings" ? "page" : undefined}
            >
              Meus agendamentos
            </button>
            <button
              className="border-b-2 border-transparent px-1 py-3 text-sm font-bold text-forest transition hover:text-coral-dark"
              onClick={() => setHelp(true)}
            >
              Como funciona
            </button>
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            {!hasProfessionalProfile && (
              <>
                <button
                  className={`inline-flex items-center gap-1 border-0 bg-transparent text-[.72rem] font-bold whitespace-nowrap text-forest transition hover:text-coral-dark sm:gap-1.5 sm:text-sm ${view === "professional" ? "text-coral-dark" : ""}`}
                  onClick={openProfessional}
                >
                  <span>Sou profissional</span>
                  <ArrowRight className="shrink-0" size={15} />
                </button>
                <span className="h-5 w-px bg-line sm:h-6" />
              </>
            )}
            {initial.viewer ? (
              <div className="relative" ref={accountMenuRef}>
                <button
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-2 text-sm font-bold transition hover:border-forest-3"
                  aria-label={`Abrir menu da conta de ${initial.viewer.name}`}
                  aria-controls="account-menu-popover"
                  aria-expanded={accountOpen}
                  onClick={() => setAccountOpen((open) => !open)}
                >
                  <UserRound size={17} />
                  <span>{initial.viewer.name.split(" ")[0]}</span>
                  <ChevronDown className="transition" size={14} />
                </button>
                {accountOpen && (
                  <div
                    className="absolute right-0 top-[calc(100%+10px)] z-50 grid min-w-60 gap-1 rounded-xl border border-line bg-paper p-2 shadow-card"
                    id="account-menu-popover"
                    aria-label="Ações da conta"
                  >
                    <div className="grid gap-0.5 px-3 py-2 text-sm">
                      <strong>{initial.viewer.name}</strong>
                      <span>{initial.viewer.email}</span>
                    </div>
                    <button
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-forest transition hover:bg-cream"
                      onClick={() => {
                        navigate("bookings");
                      }}
                    >
                      <CalendarCheck2 size={16} />
                      Meus agendamentos
                    </button>
                    {hasProfessionalProfile && (
                      <>
                        <button
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-forest transition hover:bg-cream"
                          onClick={() => {
                            setAccountOpen(false);
                            setEditingProfile(true);
                          }}
                        >
                          <Pencil size={16} />
                          Editar perfil
                        </button>
                        <button
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-forest transition hover:bg-cream"
                          onClick={() => {
                            navigate("professional");
                          }}
                        >
                          <Sparkles size={16} />
                          Painel profissional
                        </button>
                      </>
                    )}
                    <span className="my-1 h-px bg-line" />
                    <button
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-coral-dark transition hover:bg-[#f9e5df]"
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
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-2 text-sm font-bold transition hover:border-forest-3 sm:gap-2 sm:px-3"
                aria-label="Entrar na conta"
                onClick={openAuth}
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
          <div className="mx-auto w-[min(1180px,calc(100%-40px))]">
            <div
              className="flex items-start justify-between gap-2.5 rounded-xl bg-[#f9e5df] p-3.5 text-[.79rem] text-[#7d3e32]"
              role="alert"
            >
              {initial.error}
              <button
                className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
                onClick={refresh}
              >
                Tentar novamente
              </button>
            </div>
          </div>
        )}
        {view === "explore" ? (
          <>
            <section className="relative overflow-hidden bg-forest py-16 text-white md:py-20">
              <div className="mx-auto grid w-[min(1180px,calc(100%-40px))] items-center gap-10 lg:grid-cols-2">
                <div className="relative z-10 max-w-2xl">
                  <span className="flex items-center gap-2 text-sm font-bold text-coral-dark">
                    <span className="size-1.5 rounded-full bg-coral motion-safe:animate-pulse" />{" "}
                    Mais tempo para o que importa
                  </span>
                  <h1>
                    Sua casa em boas mãos.
                    <br />
                    <span>Seu tempo de volta.</span>
                  </h1>
                  <p>
                    Encontre o profissional certo, no horário que você precisa.
                    <br className="hidden md:block" /> Serviços em casa, sem
                    complicar a sua vida.
                  </p>
                  <div className="mt-7 flex flex-wrap gap-4 text-sm text-white/80">
                    <span className="inline-flex items-center gap-2 text-[.82rem] font-bold text-white/80">
                      <CalendarCheck2 className="text-coral" size={17} />
                      Horários disponíveis
                    </span>
                    <span className="inline-flex items-center gap-2 text-[.82rem] font-bold text-white/80">
                      <ShieldCheck className="text-coral" size={17} />
                      Preço antes de agendar
                    </span>
                  </div>
                </div>
                <div
                  className="relative hidden min-h-90 lg:block"
                  aria-hidden="true"
                >
                  <div className="absolute inset-[5px_18px_12px_15px] rounded-full border border-[#397563]/25 motion-safe:animate-pulse" />
                  <div className="absolute inset-[54px_58px_50px_70px] rounded-full border border-[#397563]/25 motion-safe:animate-pulse" />
                  <div className="absolute bottom-3 right-6 h-40 w-[105px] rotate-[26deg] rounded-[100%_0_100%_0] bg-[#cbdcc9] motion-safe:animate-pulse" />
                  <div className="absolute left-4 top-[46px] h-31 w-18 -rotate-50 rounded-[100%_0_100%_0] bg-[#cbdcc9] motion-safe:animate-pulse" />
                  <div className="absolute bottom-[43px] left-1/2 z-2 w-56 -translate-x-1/2 drop-shadow-[0_20px_20px_rgba(35,76,63,0.15)]">
                    <div className="mx-auto -mb-23 size-45 rotate-45 rounded-[18px] bg-[#3e7768]" />
                    <div className="relative h-[178px] w-56 rounded-[6px_6px_18px_18px] border-8 border-[#3e7768] bg-[#f9f4e8]">
                      <div className="absolute left-[35px] top-[34px] grid h-[65px] w-[58px] grid-cols-2 gap-[3px] rounded-[5px] border-6 border-[#d8a95a] bg-[#b9d5ce]">
                        <span className="bg-[#dceae4]" />
                        <span className="bg-[#dceae4]" />
                        <span className="bg-[#dceae4]" />
                        <span className="bg-[#dceae4]" />
                      </div>
                      <div className="absolute bottom-0 right-[35px] h-[104px] w-[61px] rounded-t-[30px] border-6 border-b-0 border-[#c65e41] bg-[#e57b58]">
                        <span className="absolute left-3 top-13 size-1.5 rounded-full bg-[#f7d68a]" />
                      </div>
                      <div className="absolute -bottom-2 -left-7 h-17.5 w-14.5">
                        <i className="absolute left-0.5 top-0 h-[39px] w-[25px] origin-bottom-right rotate-5 rounded-[100%_0_100%_0] bg-[#5f9980]" />
                        <i className="absolute left-5.5 top-2.25 h-[39px] w-[25px] origin-bottom-right rotate-60 rounded-[100%_0_100%_0] bg-[#5f9980]" />
                        <i className="absolute left-2 top-6.25 h-[39px] w-[25px] origin-bottom-right -rotate-42 rounded-[100%_0_100%_0] bg-[#5f9980]" />
                        <b className="absolute bottom-0 left-3 h-[29px] w-9 bg-[#c56a4c] [clip-path:polygon(0_0,100%_0,86%_100%,14%_100%)]" />
                      </div>
                    </div>
                  </div>
                  <div className="absolute bottom-[43px] left-[13px] z-4 flex items-center gap-2.5 rounded-[11px] bg-paper/94 px-[15px] py-[11px] text-[.73rem] text-forest shadow-soft">
                    <span className="grid size-8 place-items-center rounded-full bg-forest-2 text-white">
                      <Check size={19} />
                    </span>
                    <div className="grid">
                      <strong>Tá na agenda!</strong>
                      <small className="text-muted">
                        Mais tranquilidade para você
                      </small>
                    </div>
                  </div>
                  <Sparkles
                    className="pointer-events-none absolute left-[21%] top-1.5 text-coral motion-safe:animate-pulse"
                    size={30}
                  />
                  <div className="absolute bottom-[42px] right-[11%] size-[13px] rounded-full bg-sun motion-safe:animate-ping" />
                </div>
              </div>
              <form
                className="relative z-50 mx-auto -mb-10 grid w-[min(1180px,calc(100%-40px))] grid-cols-1 rounded-2xl border border-line bg-paper p-2 shadow-card md:z-20 md:grid-cols-2 lg:grid-cols-5"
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
                <label className="grid min-h-16 gap-1 border-b border-line px-3 py-2 last:border-0 lg:border-b-0 lg:border-r lg:col-span-2">
                  <Search size={20} />
                  <span>
                    <span className="text-xs font-bold text-muted">
                      Do que você precisa?
                    </span>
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
                <label className="grid min-h-16 gap-1 border-b border-line px-3 py-2 last:border-0 lg:border-b-0 lg:border-r">
                  <MapPin size={20} />
                  <span>
                    <span className="text-xs font-bold text-muted">Onde?</span>
                    <select
                      className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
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
                      <option value="all">Todas as RAs</option>
                      {initial.neighborhoods.map((neighborhood) => (
                        <option key={neighborhood}>{neighborhood}</option>
                      ))}
                    </select>
                  </span>
                </label>
                <label className="grid min-h-16 gap-1 border-b border-line px-3 py-2 last:border-0 lg:border-b-0 lg:border-r">
                  <CalendarDays size={20} />
                  <span>
                    <span className="text-xs font-bold text-muted">
                      Qual dia?
                    </span>
                    <input
                      className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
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
                <label className="grid min-h-16 gap-1 border-b border-line px-3 py-2 last:border-0 lg:border-b-0 lg:border-r ">
                  <Clock3 size={20} />
                  <span>
                    <span className="text-xs font-bold text-muted">
                      Horário
                    </span>
                    <select
                      className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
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
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark m-1 justify-center"
                  disabled={searching}
                >
                  <Search size={19} />
                  {searching ? "Buscando…" : "Buscar"}
                </button>
              </form>
            </section>
            <div className="mx-auto w-[min(1180px,calc(100%-40px))]">
              <section className="py-20" aria-label="Categorias de serviços">
                <div className="mb-7 flex items-end justify-between gap-4">
                  <div>
                    <h2>Um cuidado para cada necessidade</h2>
                    <p className="max-w-lg text-muted">
                      {serviceCount} serviços em todas as{" "}
                      {initial.neighborhoods.length} Regiões Administrativas do
                      DF
                    </p>
                  </div>
                  <button
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-bold whitespace-nowrap text-forest transition hover:bg-mint hover:text-coral-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2"
                    type="button"
                    onClick={() => showCategory("all")}
                  >
                    Ver todos <ArrowRight size={16} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
                  {initial.categories.map((category) => (
                    <button
                      className={`group grid min-h-32 content-between rounded-xl border border-line bg-cream-2 p-4 text-left transition hover:-translate-y-1 hover:border-coral hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 ${filters.category === category.id ? "border-coral bg-[#fff6f2] ring-2 ring-coral/20" : ""}`}
                      aria-pressed={filters.category === category.id}
                      key={category.id}
                      type="button"
                      onClick={() => showCategory(category.id)}
                    >
                      <span
                        className={`grid size-12 place-items-center rounded-xl bg-mint text-forest`}
                      >
                        <CategoryIcon category={category.id} size={29} />
                      </span>
                      <span className="flex items-end justify-between gap-2">
                        <strong>{category.label}</strong>
                        <ArrowRight
                          aria-hidden="true"
                          className="shrink-0 transition-transform group-hover:translate-x-1"
                          size={16}
                        />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
              <section
                className="scroll-mt-24 pb-16"
                id="results"
                tabIndex={-1}
              >
                <div className="mb-6 flex w-full flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
                  <div>
                    <span className="mb-2 flex items-center gap-2 text-sm font-bold text-coral-dark">
                      <MapPin size={13} /> Em Brasília, DF
                    </span>
                    <h2>Gente boa, perto de você.</h2>
                    <p>
                      {results.length}{" "}
                      {results.length === 1
                        ? "profissional disponível"
                        : "profissionais disponíveis"}{" "}
                      em{" "}
                      <strong>
                        {filters.neighborhood === "all"
                          ? "todas as RAs"
                          : filters.neighborhood}
                      </strong>{" "}
                      · {formatDay(filters.day)}
                      {filters.time !== "any" && ` às ${filters.time}`}
                    </p>
                  </div>
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <button
                      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 border border-forest-3 bg-transparent text-forest hover:bg-mint relative sm:px-5 ${filterPanel ? "border-coral text-coral-dark" : ""}`}
                      onClick={() => setFilterPanel(!filterPanel)}
                      aria-expanded={filterPanel}
                    >
                      <SlidersHorizontal size={16} />
                      Filtros
                      {(maxPrice !== null ||
                        onlyFavorites ||
                        filters.query) && (
                        <span className="absolute right-2 top-2 size-2 rounded-full bg-coral" />
                      )}
                    </button>
                    <label className="min-w-0 flex-1 sm:flex-none">
                      <span className="sr-only">Ordenar profissionais</span>
                      <select
                        className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15 sm:w-45"
                        value={sort}
                        onChange={(e) =>
                          setSort(e.target.value as MarketplaceUrlState["sort"])
                        }
                      >
                        <option value="recommended">Melhor avaliação</option>
                        <option value="price">Menor preço</option>
                        <option value="earliest">Primeiro horário</option>
                      </select>
                    </label>
                  </div>
                </div>
                {filterPanel && (
                  <div className="mb-6 grid gap-4 rounded-xl border border-line bg-paper p-4 md:grid-cols-3">
                    <label className="grid gap-1.5 text-sm font-bold text-forest">
                      Buscar pelo nome ou serviço
                      <input
                        className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
                        placeholder="Nome ou tipo de serviço"
                        value={filters.query}
                        onChange={(e) => {
                          setFilters({ ...filters, query: e.target.value });
                          setDraft({ ...draft, query: e.target.value });
                        }}
                      />
                    </label>
                    <label className="grid gap-1.5 text-sm font-bold text-forest">
                      Até {money(priceLimit * 100)} por serviço
                      <input
                        className="w-full accent-coral"
                        type="range"
                        min={10}
                        max={maximumPrice}
                        step={10}
                        value={priceLimit}
                        onChange={(e) => setMaxPrice(Number(e.target.value))}
                      />
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        className="size-4 accent-coral"
                        type="checkbox"
                        checked={onlyFavorites}
                        onChange={(e) => setOnlyFavorites(e.target.checked)}
                      />
                      Somente favoritos
                    </label>
                    <button
                      className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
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
                  <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                    {results.map(({ pro, slots }) => (
                      <article
                        className="rounded-2xl border border-line bg-paper p-5 shadow-soft transition hover:-translate-y-1 hover:shadow-card"
                        key={pro.id}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-mint font-display font-extrabold text-forest">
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
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#e6f0e9] px-2 py-1 text-xs font-bold text-[#3e6559]">
                            <span />
                            Disponível
                          </span>
                          <button
                            className={`grid size-9 place-items-center rounded-full border border-line bg-paper text-muted hover:text-coral-dark ${favorites.includes(pro.id) ? "border-coral text-coral" : ""}`}
                            aria-label={`${favorites.includes(pro.id) ? "Remover" : "Adicionar"} ${pro.name} ${favorites.includes(pro.id) ? "dos" : "aos"} favoritos`}
                            aria-pressed={favorites.includes(pro.id)}
                            onClick={() => toggleFavorite(pro.id)}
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
                        <p className="mt-1 text-sm font-bold text-coral-dark">
                          {serviceNames.get(pro.serviceType)}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {pro.title.split(" · ")[0]}
                        </p>
                        {pro.gallery?.length ? (
                          <>
                            <div className="mt-4 grid grid-cols-3 gap-2">
                              {pro.gallery.slice(0, 3).map((image) => (
                                <div
                                  className="relative aspect-[4/3] overflow-hidden rounded-lg bg-cream"
                                  key={image.id}
                                >
                                  <Image
                                    src={image.url}
                                    alt={`Trabalho realizado por ${pro.name}`}
                                    fill
                                    sizes="(max-width: 768px) 30vw, 120px"
                                    className="object-cover"
                                  />
                                </div>
                              ))}
                            </div>
                            {pro.gallery.length > 3 && (
                              <button
                                type="button"
                                className="mt-2 inline-flex items-center gap-1 border-0 bg-transparent p-0 text-sm font-bold text-forest transition hover:text-coral-dark"
                                onClick={() => setGalleryProfessional(pro)}
                              >
                                Ver as {pro.gallery.length} fotos{" "}
                                <ArrowRight size={15} />
                              </button>
                            )}
                          </>
                        ) : null}
                        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                          <span className="inline-flex items-center gap-1 text-[#b68117]">
                            <Star size={14} fill="currentColor" />
                            {pro.reviewCount ? pro.rating.toFixed(1) : "Novo"}
                            <span className="text-muted">
                              {pro.reviewCount
                                ? `(${pro.reviewCount} avaliações)`
                                : "no Chamaí"}
                            </span>
                          </span>
                          <details className="group relative max-w-full">
                            <summary className="flex cursor-pointer list-none items-center gap-1 text-left [&::-webkit-details-marker]:hidden">
                              <MapPin className="shrink-0" size={13} />
                              {filters.neighborhood !== "all" ? (
                                <span>Atende em {filters.neighborhood}</span>
                              ) : pro.neighborhoods.length ===
                                initial.neighborhoods.length ? (
                                <span>Atende em todo o DF</span>
                              ) : (
                                <span className="truncate">
                                  {pro.neighborhoods.slice(0, 2).join(" · ")}
                                  {pro.neighborhoods.length > 2 &&
                                    ` +${pro.neighborhoods.length - 2} RAs`}
                                </span>
                              )}
                            </summary>
                            {filters.neighborhood === "all" &&
                              pro.neighborhoods.length > 1 && (
                                <div className="absolute left-0 top-[calc(100%+6px)] z-10 grid w-64 gap-2 rounded-lg border border-line bg-paper p-3 text-xs text-forest shadow-soft">
                                  <strong>
                                    {pro.neighborhoods.length ===
                                    initial.neighborhoods.length
                                      ? "Cobertura em todo o DF"
                                      : `${pro.neighborhoods.length} RAs atendidas`}
                                  </strong>
                                  <span className="leading-relaxed">
                                    {pro.neighborhoods.join(" · ")}
                                  </span>
                                </div>
                              )}
                          </details>
                        </div>
                        <div className="my-4 h-px bg-line" />
                        <div className="flex items-center gap-1.5 text-xs font-bold text-muted">
                          <Clock3 size={14} />
                          <span>
                            {pro.duration === 480
                              ? "Disponível no dia "
                              : "Horários em "}
                            {new Date(
                              `${filters.day}T12:00:00-03:00`,
                            ).toLocaleDateString("pt-BR", {
                              day: "2-digit",
                              month: "2-digit",
                            })}
                          </span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {pro.duration === 480 ? (
                            <button
                              className="rounded-lg border border-line bg-paper px-3 py-2 text-sm font-bold text-forest transition hover:border-forest-3 hover:bg-mint"
                              onClick={() => setSelected({ pro })}
                            >
                              Escolher este dia
                            </button>
                          ) : (
                            slots.slice(0, 3).map((s) => (
                              <button
                                className="rounded-lg border border-line bg-paper px-3 py-2 text-sm font-bold text-forest transition hover:border-forest-3 hover:bg-mint"
                                key={s}
                                onClick={() => setSelected({ pro, slot: s })}
                              >
                                {formatTime(s)}
                              </button>
                            ))
                          )}
                          {pro.duration !== 480 && slots.length > 3 && (
                            <button
                              className="rounded-lg border border-line bg-paper px-3 py-2 text-sm font-bold text-forest transition hover:border-forest-3 hover:bg-mint border-dashed text-muted"
                              onClick={() => setSelected({ pro })}
                            >
                              +{slots.length - 3}
                            </button>
                          )}
                        </div>
                        <div className="mt-5 flex items-center justify-between gap-3">
                          <div>
                            <strong>{money(pro.price)}</strong>
                            <span>
                              {pro.duration === 480
                                ? " / por dia"
                                : ` / ${durationLabel(pro.duration)}`}
                            </span>
                          </div>
                          <button
                            className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-sm font-bold text-coral-dark hover:text-coral"
                            onClick={() => setSelected({ pro })}
                          >
                            Ver e agendar <ArrowRight size={15} />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-[#c9cec8] bg-white/45 p-10 text-center">
                    <Search size={36} />
                    <h3>Nenhum horário por aqui, ainda.</h3>
                    <p>
                      Experimente outra data, Região Administrativa ou serviço.
                      Novos profissionais poderão aparecer conforme o Chamaí
                      crescer.
                    </p>
                    <button
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 border border-forest-3 bg-transparent text-forest hover:bg-mint"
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
              <section className="mb-7 grid min-h-37 items-center gap-5 rounded-[17px] bg-forest px-8 py-7 text-white lg:grid-cols-[1.1fr_1fr_auto_1fr_auto_1.2fr]">
                <div>
                  <span className="flex items-center gap-2 text-sm font-bold text-[#efad91]">
                    Como funciona
                  </span>
                  <h2 className="mt-2 text-[1.7rem] leading-[1.1]">
                    Precisou?
                    <br />
                    Chamaí.
                  </h2>
                </div>
                <div className="flex items-start gap-3">
                  <span className="font-display text-[.73rem] font-extrabold text-[#efad91]">
                    01
                  </span>
                  <div>
                    <h3 className="mb-1 text-[.78rem] font-bold">
                      Encontre seu profissional
                    </h3>
                    <p className="text-[.68rem] text-[#aabdb6]">
                      Escolha o serviço e a região.
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="hidden text-[#6b8c82] lg:block"
                  size={19}
                />
                <div className="flex items-start gap-3">
                  <span className="font-display text-[.73rem] font-extrabold text-[#efad91]">
                    02
                  </span>
                  <div>
                    <h3 className="mb-1 text-[.78rem] font-bold">
                      Reserve seu horário
                    </h3>
                    <p className="text-[.68rem] text-[#aabdb6]">
                      Veja a agenda e confirme.
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="hidden text-[#6b8c82] lg:block"
                  size={19}
                />
                <div className="flex items-start gap-3">
                  <span className="font-display text-[.73rem] font-extrabold text-[#efad91]">
                    03
                  </span>
                  <div>
                    <h3 className="mb-1 text-[.78rem] font-bold">
                      Deixe o cuidado com a gente
                    </h3>
                    <p className="text-[.68rem] text-[#aabdb6]">
                      Acompanhe e depois avalie.
                    </p>
                  </div>
                </div>
              </section>
              <section className="mb-17.5 grid min-h-27.5 items-center gap-[22px] rounded-2xl border border-[#e0d8c6] bg-[#f4ecdc] px-[31px] py-[22px] md:grid-cols-[auto_1fr_auto]">
                <div className="grid size-[55px] place-items-center rounded-full bg-[#d7e4da]">
                  <Image
                    src="/chamai_icon_color_vectorized.svg"
                    alt=""
                    width={1254}
                    height={1254}
                    className="size-9 object-contain"
                  />
                </div>
                <div>
                  <h2>Seu talento merece uma agenda cheia.</h2>
                  <p>
                    Ofereça seus serviços e conecte-se a novos clientes em
                    Brasília.
                  </p>
                </div>
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 border border-forest-3 bg-transparent text-forest hover:bg-mint"
                  onClick={openProfessional}
                >
                  Quero ser profissional <ArrowRight size={17} />
                </button>
              </section>
            </div>
          </>
        ) : (
          <div className="mx-auto w-[min(1180px,calc(100%-40px))] py-12">
            <div className="mb-8 max-w-2xl">
              <span className="flex items-center gap-2 text-[.69rem] font-extrabold tracking-[.14em] text-coral-dark">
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
                <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-[#c9cec8] bg-white/45 p-10 text-center">
                  <UserRound size={36} />
                  <h3>Seus cuidados em um só lugar.</h3>
                  <p>Entre na sua conta para ver seus agendamentos.</p>
                  <button
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
                    onClick={openAuth}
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
                  onReschedule={(booking) => {
                    const pro = professionals.find(
                      (item) => item.id === booking.professionalServiceId,
                    );
                    if (pro)
                      setSelected({ pro, rescheduleBookingId: booking.id });
                  }}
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
                onAuth={openProfessional}
                onRefresh={refresh}
              />
            )}
          </div>
        )}
      </main>
      <footer className="border-t border-line bg-paper px-0 pb-24 pt-8 md:py-8">
        <div className="mx-auto w-[min(1180px,calc(100%-40px))] flex flex-wrap items-center justify-between gap-4 text-sm text-muted">
          <div>
            <button
              className="mb-2 inline-flex items-center border-0 bg-transparent"
              aria-label="Chamaí, página inicial"
              onClick={explore}
            >
              <Image
                src="/chamai_logo_color_vectorized.svg"
                alt="Chamaí"
                width={2172}
                height={724}
                className="h-8 w-auto"
              />
            </button>
            <p>Cuidado que chega até você.</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>Feito com carinho para Brasília–DF.</span>
            <a
              className="font-bold text-forest transition hover:text-coral-dark"
              href="/privacidade"
            >
              Privacidade
            </a>
            <a
              className="font-bold text-forest transition hover:text-coral-dark"
              href="/termos"
            >
              Termos de Uso
            </a>
            <button
              className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
              onClick={() => setHelp(true)}
            >
              Sobre o Chamaí <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </footer>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-3 border-t border-line bg-paper/95 backdrop-blur md:hidden"
        aria-label="Navegação no celular"
      >
        <button
          className={`grid place-content-center justify-items-center gap-0.5 text-[.61rem] font-bold ${view === "explore" ? "text-coral-dark" : "text-muted"}`}
          onClick={explore}
          aria-current={view === "explore" ? "page" : undefined}
        >
          <Search size={21} />
          Explorar
        </button>
        <button
          className={`grid place-content-center justify-items-center gap-0.5 text-[.61rem] font-bold ${view === "bookings" ? "text-coral-dark" : "text-muted"}`}
          onClick={() => navigate("bookings")}
          aria-current={view === "bookings" ? "page" : undefined}
        >
          <CalendarDays size={21} />
          Agenda
        </button>
        <button
          className={`grid place-content-center justify-items-center gap-0.5 text-[.61rem] font-bold ${view === "professional" ? "text-coral-dark" : "text-muted"}`}
          onClick={openProfessional}
          aria-current={view === "professional" ? "page" : undefined}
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
          neighborhoods={initial.neighborhoods}
          schedules={schedules}
          busy={busy}
          viewer={initial.viewer}
          savedAddresses={initial.savedAddresses}
          rescheduleBookingId={selected.rescheduleBookingId}
          onClose={() => setSelected(null)}
          onAuth={openAuth}
          onBooked={() => {
            setSelected(null);
            navigate("bookings");
            router.refresh();
          }}
        />
      )}
      {galleryProfessional && (
        <Dialog
          title={`Trabalhos de ${galleryProfessional.name}`}
          onClose={() => setGalleryProfessional(null)}
        >
          <div className="grid grid-cols-2 gap-3 p-5 md:grid-cols-3 md:p-6">
            {galleryProfessional.gallery?.map((image) => (
              <div
                className="relative aspect-[4/3] overflow-hidden rounded-xl bg-cream"
                key={image.id}
              >
                <Image
                  src={image.url}
                  alt={`Trabalho realizado por ${galleryProfessional.name}`}
                  fill
                  sizes="(max-width: 768px) 45vw, 220px"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        </Dialog>
      )}
      {auth && (
        <AuthDialog
          professionalIntent={authForProfessional}
          onClose={() => {
            setAuth(false);
            setAuthForProfessional(false);
          }}
          onSuccess={() => {
            setAuth(false);
            if (authForProfessional) setProfessionalRegistration(true);
            setAuthForProfessional(false);
            router.refresh();
          }}
        />
      )}
      {professionalRegistration && (
        <ProfessionalRegistrationDialog
          viewer={initial.viewer}
          onClose={() => setProfessionalRegistration(false)}
          onLogin={() => {
            setProfessionalRegistration(false);
            setAuthForProfessional(true);
            setAuth(true);
          }}
          onSuccess={() => {
            setProfessionalRegistration(false);
            navigate("professional");
            router.refresh();
          }}
        />
      )}
      {editingProfile && initial.viewer && (
        <ProfessionalProfileDialog
          viewer={initial.viewer}
          onClose={() => setEditingProfile(false)}
          onRefresh={refresh}
        />
      )}
      {help && (
        <Dialog
          title="Precisou de uma mão? Chamaí."
          onClose={() => setHelp(false)}
        >
          <div className="grid gap-4.5 p-5 md:p-6 grid gap-4.5">
            <p>
              O Chamaí conecta moradores de Brasília a profissionais que atendem
              em casa.
            </p>
            <ol className="grid list-decimal gap-2 pl-5">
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
            <div className="flex items-start gap-2.5 rounded-xl bg-[#e6f0e9] p-3.5 text-[.79rem] text-[#3e6559]">
              <ShieldCheck size={22} />
              <p>
                O preço mostrado é do serviço descrito. Nesta versão, o
                pagamento é combinado diretamente com o profissional.
              </p>
            </div>
            <p className="text-muted">
              Os profissionais cadastram seus próprios serviços e agendas. O
              Chamaí ainda não oferece verificação de documentos nem pagamento
              online.
            </p>
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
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
