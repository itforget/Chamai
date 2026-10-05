"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronDown,
  LogOut,
  MapPin,
  Pencil,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import {
  addDays,
  availableSlots,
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
import {
  clearPendingBookingIntent,
  readPendingBookingIntent,
  savePendingBookingIntent,
  type PendingBookingIntent,
} from "@/modules/bookings/pending-intent";
import { BookingDialog } from "./booking-dialog";
import { AuthDialog } from "./auth-dialog";
import { BookingsView } from "./bookings-view";
import { ProfessionalView } from "./professional-view";
import { Dialog } from "./dialog";
import { MarketplaceSearch } from "./marketplace-search";
import { MarketplaceCategories } from "./marketplace-categories";
import { ProfessionalCard } from "./professional-card";
import { ProfessionalInvitation } from "./professional-invitation";
import { ProfessionalRegistrationDialog } from "./professional-registration-dialog";
import { ProfessionalProfileDialog } from "./professional-profile-dialog";
import { CustomerProfileDialog } from "./customer-profile-dialog";
import { AccountDeletionDialog } from "./account-deletion-dialog";
import { EmptyState } from "./empty-state";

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
    day?: string;
    slot?: string;
    rescheduleBookingId?: string;
  } | null>(null);
  const [auth, setAuth] = useState(false);
  const [authForProfessional, setAuthForProfessional] = useState(false);
  const [professionalRegistration, setProfessionalRegistration] =
    useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [help, setHelp] = useState(false);
  const [maxPrice, setMaxPrice] = useState<number | null>(
    initialUrlState.maxPrice,
  );
  const [filterPanel, setFilterPanel] = useState(initialUrlState.filterPanel);
  const [favorites, setFavorites] = useState<string[]>(initial.favoriteIds);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [galleryProfessional, setGalleryProfessional] =
    useState<Professional | null>(null);
  const [searching, startSearch] = useTransition();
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

  function openAuth(intent?: PendingBookingIntent) {
    if (intent) savePendingBookingIntent(intent);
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
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (
        event !== "INITIAL_SESSION" &&
        event !== "SIGNED_IN" &&
        event !== "SIGNED_OUT"
      )
        return;
      if ((session?.user.id ?? null) !== (initial.viewer?.id ?? null))
        router.refresh();
    });
    return () => data.subscription.unsubscribe();
  }, [initial.viewer?.id, router]);
  useEffect(() => {
    if (!initial.viewer) return;
    const intent = readPendingBookingIntent();
    if (!intent) return;
    const pro = professionals.find((item) => item.id === intent.serviceId);
    if (!pro) return;
    clearPendingBookingIntent();
    const timeout = window.setTimeout(() => {
      setSelected({
        pro,
        day: intent.day,
        slot: intent.slot,
        ...(intent.rescheduleBookingId
          ? { rescheduleBookingId: intent.rescheduleBookingId }
          : {}),
      });
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [initial.viewer, professionals]);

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
    if (params.get("professional") !== "1") return;
    params.delete("professional");
    const search = params.toString();
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}${search ? `?${search}` : ""}`,
    );
    const timeout = window.setTimeout(() => {
      if (hasProfessionalProfile) setView("professional");
      else if (initial.viewer) setProfessionalRegistration(true);
      else {
        setAuthForProfessional(true);
        setAuth(true);
      }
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

  function resetSearch() {
    const next = {
      category: "all" as const,
      serviceType: "all" as const,
      neighborhood: "all",
      day: defaultDay,
      time: "any",
      query: "",
    };
    setFilters(next);
    setDraft(next);
    setSort("recommended");
    setMaxPrice(null);
    setOnlyFavorites(false);
    setFilterPanel(false);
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
      resultsSection?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-18.5 w-[min(1180px,calc(100%-40px))] items-center justify-between gap-2 sm:gap-5">
          <button
            className="inline-flex min-h-11 items-center rounded-lg border-0 bg-transparent"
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
                  className={`inline-flex min-h-11 items-center gap-1 rounded-lg border-0 bg-transparent px-1.5 text-xs font-bold whitespace-nowrap text-forest transition-colors hover:bg-mint hover:text-coral-dark sm:gap-1.5 sm:px-2 sm:text-sm ${view === "professional" ? "text-coral-dark" : ""}`}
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
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-paper px-3 py-2 text-sm font-bold transition-colors hover:border-forest-3"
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
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-forest transition-colors hover:bg-cream"
                      onClick={() => {
                        navigate("bookings");
                      }}
                    >
                      <CalendarCheck2 size={16} />
                      Meus agendamentos
                    </button>
                    <button
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-forest transition-colors hover:bg-cream"
                      onClick={() => {
                        setAccountOpen(false);
                        setEditingProfile(true);
                      }}
                    >
                      <Pencil size={16} />
                      Editar perfil
                    </button>
                    {hasProfessionalProfile && (
                      <>
                        <button
                          className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-forest transition-colors hover:bg-cream"
                          onClick={() => {
                            navigate("professional");
                          }}
                        >
                          <Sparkles size={16} />
                          Painel profissional
                        </button>
                      </>
                    )}
                    <button
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-coral-dark transition-colors hover:bg-danger-bg"
                      onClick={() => {
                        setAccountOpen(false);
                        setDeletingAccount(true);
                      }}
                    >
                      <Trash2 size={16} />
                      Excluir conta
                    </button>
                    <span className="my-1 h-px bg-line" />
                    <button
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-bold text-coral-dark transition-colors hover:bg-danger-bg"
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
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-2 text-sm font-bold transition-colors hover:border-forest-3 sm:gap-2 sm:px-3"
                aria-label="Entrar na conta"
                onClick={() => openAuth()}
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
              className="flex items-start justify-between gap-2.5 rounded-xl bg-danger-bg p-3.5 text-sm text-danger-text"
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
            <section className="relative bg-forest py-7 text-white sm:py-12 lg:py-14">
              <div className="mx-auto grid w-[min(1180px,calc(100%-40px))] items-center gap-10 lg:grid-cols-2">
                <div className="relative z-10 max-w-2xl">
                  <h1 className="max-w-xl font-display text-[2.125rem] font-extrabold leading-[1.12] tracking-tight text-balance sm:text-5xl lg:text-[3.5rem]">
                    Sua casa em boas mãos.
                    <br />
                    <span>Seu tempo de volta.</span>
                  </h1>
                  <p className="mt-3 max-w-lg text-base leading-relaxed text-white/85 sm:mt-5 sm:text-lg">
                    Encontre profissionais em Brasília. Veja o preço, escolha o
                    horário e agende.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-x-4 gap-y-3 text-white/85 sm:mt-6 sm:gap-x-5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold sm:gap-2 sm:text-sm">
                      <CalendarCheck2
                        aria-hidden="true"
                        className="text-coral"
                        size={17}
                      />
                      Agenda disponível
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold sm:gap-2 sm:text-sm">
                      <ShieldCheck
                        aria-hidden="true"
                        className="text-coral"
                        size={17}
                      />
                      Preço antes de agendar
                    </span>
                  </div>
                </div>
                <div
                  className="relative hidden min-h-80 lg:block"
                  aria-hidden="true"
                >
                  <div className="hero-orbit absolute inset-[5px_18px_12px_15px] rounded-full border border-[#397563]/25" />
                  <div className="hero-orbit absolute inset-[54px_58px_50px_70px] rounded-full border border-[#397563]/25" />
                  <div className="hero-leaf hero-leaf-a absolute bottom-3 right-6 h-40 w-26.25 rotate-26 rounded-[100%_0_100%_0] bg-[#cbdcc9]" />
                  <div className="hero-leaf hero-leaf-b absolute left-4 top-11.5 h-31 w-18 -rotate-50 rounded-[100%_0_100%_0] bg-[#cbdcc9]" />
                  <div className="hero-house absolute bottom-10.75 left-1/2 z-2 w-56 -translate-x-1/2 drop-shadow-[0_20px_20px_rgba(35,76,63,0.15)]">
                    <svg
                      className="hero-house-roof relative -left-4 z-10 -mb-px block h-22 w-64 overflow-visible"
                      viewBox="0 0 256 88"
                      aria-hidden="true"
                    >
                      <path d="M128 0 L256 80 H0 Z" fill="#3e7768" />
                      <rect
                        x="0"
                        y="79"
                        width="256"
                        height="9"
                        rx="2"
                        fill="#315f54"
                      />
                    </svg>
                    <div className="relative z-0 h-44.5 w-56 rounded-[6px_6px_18px_18px] border-8 border-[#3e7768] bg-[#f9f4e8]">
                      <div className="absolute left-8.75 top-8.5 grid h-16.25 w-14.5 grid-cols-2 gap-0.75 rounded-[5px] border-6 border-[#d8a95a] bg-[#b9d5ce]">
                        <span className="bg-[#dceae4]" />
                        <span className="bg-[#dceae4]" />
                        <span className="bg-[#dceae4]" />
                        <span className="bg-[#dceae4]" />
                      </div>
                      <div className="absolute bottom-0 right-8.75 h-26 w-15.25 rounded-t-[30px] border-6 border-b-0 border-[#c65e41] bg-[#e57b58]">
                        <span className="absolute left-3 top-13 size-1.5 rounded-full bg-[#f7d68a]" />
                      </div>
                      <div className="absolute -bottom-2 -left-7 h-17.5 w-14.5">
                        <i className="hero-leaf hero-leaf-a absolute left-0.5 top-0 h-9.75 w-6.25 origin-bottom-right rotate-5 rounded-[100%_0_100%_0] bg-[#5f9980]" />
                        <i className="hero-leaf hero-leaf-b absolute left-5.5 top-2.25 h-9.75 w-6.25 origin-bottom-right rotate-60 rounded-[100%_0_100%_0] bg-[#5f9980]" />
                        <i className="hero-leaf hero-leaf-c absolute left-2 top-6.25 h-9.75 w-6.25 origin-bottom-right -rotate-42 rounded-[100%_0_100%_0] bg-[#5f9980]" />
                        <b className="absolute bottom-0 left-3 h-7.25 w-9 bg-[#c56a4c] [clip-path:polygon(0_0,100%_0,86%_100%,14%_100%)]" />
                      </div>
                    </div>
                  </div>
                  <div className="hero-badge absolute bottom-10.75 left-3.25 z-4 flex items-center gap-2.5 rounded-[11px] bg-paper/94 px-3.75 py-2.75 text-[.73rem] text-forest shadow-soft">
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
                    className="hero-sparkle pointer-events-none absolute left-[21%] top-1.5 text-coral"
                    size={30}
                  />
                  <div className="hero-dot absolute bottom-10.5 right-[11%] size-3.25 rounded-full bg-sun" />
                </div>
              </div>
              <div className="mx-auto w-[min(1180px,calc(100%-40px))]">
                <MarketplaceSearch
                  value={draft}
                  defaultDay={defaultDay}
                  serviceGroups={initial.serviceGroups}
                  neighborhoods={initial.neighborhoods}
                  timeOptions={timeOptions}
                  searching={searching}
                  onChange={(next) =>
                    setDraft((current) => ({
                      ...current,
                      ...next,
                      category:
                        next.serviceType !== current.serviceType
                          ? "all"
                          : current.category,
                    }))
                  }
                  onSearch={() => {
                    startSearch(() => {
                      setFilters(draft);
                      router.refresh();
                    });
                    window.requestAnimationFrame(() => {
                      const section = document.getElementById("results");
                      section?.focus({ preventScroll: true });
                      section?.scrollIntoView({
                        behavior: window.matchMedia(
                          "(prefers-reduced-motion: reduce)",
                        ).matches
                          ? "auto"
                          : "smooth",
                        block: "start",
                      });
                    });
                  }}
                />
              </div>
            </section>
            <div className="mx-auto w-[min(1180px,calc(100%-40px))]">
              <MarketplaceCategories
                categories={initial.categories}
                selected={filters.category}
                onSelect={showCategory}
              />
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
                    <h2 className="font-display text-2xl font-extrabold leading-tight tracking-tight text-balance text-forest sm:text-3xl">
                      Gente boa, perto de você.
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-copy sm:text-base">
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
                      className={`ui-button ui-button-secondary relative min-h-11 px-4 py-2.5 sm:px-5 ${filterPanel ? "border-coral text-coral-dark" : ""}`}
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
                    {results.map(({ pro, slots }, index) => (
                      <div
                        className="motion-reveal"
                        key={pro.id}
                        style={{ animationDelay: `${index * 55}ms` }}
                      >
                        <ProfessionalCard
                          pro={pro}
                          slots={slots}
                          serviceName={
                            serviceNames.get(pro.serviceType) || pro.title
                          }
                          day={filters.day}
                          neighborhood={filters.neighborhood}
                          neighborhoodCount={initial.neighborhoods.length}
                          favorite={favorites.includes(pro.id)}
                          onFavorite={() => toggleFavorite(pro.id)}
                          onBook={(slot) => setSelected({ pro, slot })}
                          onGallery={() => setGalleryProfessional(pro)}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-line bg-paper/45 p-10 text-center">
                    <Search size={36} aria-hidden="true" />
                    <h3 className="font-display text-xl font-extrabold text-forest">
                      {onlyFavorites
                        ? "Você ainda não salvou favoritos."
                        : "Ainda não encontramos uma boa opção."}
                    </h3>
                    <p className="max-w-lg text-sm leading-relaxed text-copy sm:text-base">
                      {onlyFavorites
                        ? "Remova o filtro de favoritos para explorar todos os profissionais disponíveis."
                        : "Tente outra data, horário, Região Administrativa ou serviço. A rede de profissionais do Distrito Federal ainda está crescendo."}
                    </p>
                    <div className="mt-2 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        className="ui-button ui-button-primary"
                        onClick={resetSearch}
                      >
                        Limpar busca <ArrowRight size={17} />
                      </button>
                      {!onlyFavorites && (
                        <button
                          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-forest-3 bg-transparent px-5 py-3 text-sm font-bold text-forest transition hover:bg-mint"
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
                      )}
                    </div>
                  </div>
                )}
              </section>
              <section className="mb-7 grid items-center gap-6 rounded-2xl bg-forest px-6 py-7 text-white sm:px-8 lg:grid-cols-[1.1fr_1fr_auto_1fr_auto_1.2fr]">
                <div>
                  <h2 className="font-display text-2xl font-extrabold leading-tight">
                    Precisou?
                    <br />
                    Chamaí.
                  </h2>
                </div>
                <div className="flex items-start gap-3">
                  <span className="font-display text-xs font-extrabold text-[#efad91]">
                    01
                  </span>
                  <div>
                    <h3 className="mb-1 text-sm font-bold">
                      Encontre seu profissional
                    </h3>
                    <p className="text-xs leading-relaxed text-[#aabdb6]">
                      Escolha o serviço e a região.
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="hidden text-[#6b8c82] lg:block"
                  size={19}
                />
                <div className="flex items-start gap-3">
                  <span className="font-display text-xs font-extrabold text-[#efad91]">
                    02
                  </span>
                  <div>
                    <h3 className="mb-1 text-sm font-bold">
                      Reserve seu horário
                    </h3>
                    <p className="text-xs leading-relaxed text-[#aabdb6]">
                      Veja a agenda e confirme.
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="hidden text-[#6b8c82] lg:block"
                  size={19}
                />
                <div className="flex items-start gap-3">
                  <span className="font-display text-xs font-extrabold text-[#efad91]">
                    03
                  </span>
                  <div>
                    <h3 className="mb-1 text-sm font-bold">
                      Deixe o cuidado com a gente
                    </h3>
                    <p className="text-xs leading-relaxed text-[#aabdb6]">
                      Acompanhe e depois avalie.
                    </p>
                  </div>
                </div>
              </section>
              <ProfessionalInvitation
                hasProfessionalProfile={hasProfessionalProfile}
                onOpen={openProfessional}
              />
            </div>
          </>
        ) : (
          <div className="mx-auto w-[min(1180px,calc(100%-32px))] py-8 sm:w-[min(1180px,calc(100%-40px))] sm:py-12">
            <div className="mb-8 max-w-2xl">
              <h1 className="font-display text-[30px] font-extrabold leading-tight text-forest sm:text-[40px]">
                {view === "bookings"
                  ? "Meus agendamentos"
                  : "Painel do profissional"}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-copy sm:text-lg">
                {view === "bookings"
                  ? "Seus próximos cuidados e o histórico de cada atendimento."
                  : "Gerencie sua disponibilidade, acompanhe os clientes e veja seu desempenho."}
              </p>
            </div>
            {view === "bookings" ? (
              !initial.viewer ? (
                <EmptyState
                  icon={UserRound}
                  title="Seus agendamentos, em um só lugar"
                  description="Entre na sua conta para acompanhar os próximos atendimentos e consultar seu histórico."
                >
                  <button
                    className="ui-button ui-button-primary"
                    onClick={() => openAuth()}
                  >
                    Entrar na minha conta
                  </button>
                </EmptyState>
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
                busy={initial.busy}
                neighborhoods={initial.neighborhoods}
                serviceGroups={initial.serviceGroups}
                viewer={initial.viewer}
                onAuth={openProfessional}
                onEditProfile={() => setEditingProfile(true)}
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
              className="mb-2 inline-flex min-h-11 items-center rounded-lg border-0 bg-transparent"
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
              className="inline-flex min-h-11 items-center rounded-lg px-1 font-bold text-forest transition-colors hover:bg-mint hover:text-coral-dark"
              href="/profissionais"
            >
              Sou profissional
            </a>
            <a
              className="inline-flex min-h-11 items-center rounded-lg px-1 font-bold text-forest transition-colors hover:bg-mint hover:text-coral-dark"
              href="/privacidade"
            >
              Privacidade
            </a>
            <a
              className="inline-flex min-h-11 items-center rounded-lg px-1 font-bold text-forest transition-colors hover:bg-mint hover:text-coral-dark"
              href="/termos"
            >
              Termos de Uso
            </a>
            <a
              className="inline-flex min-h-11 items-center rounded-lg px-1 font-bold text-forest transition-colors hover:bg-mint hover:text-coral-dark"
              href="/exclusao-de-dados"
            >
              Exclusão de dados
            </a>
            <button
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border-0 bg-transparent px-1 font-bold text-forest transition-colors hover:bg-mint hover:text-coral-dark"
              onClick={() => setHelp(true)}
            >
              Sobre o Chamaí <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </footer>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(4rem+env(safe-area-inset-bottom))] grid-cols-3 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur [&_button]:focus-visible:outline-none [&_button]:focus-visible:ring-2 [&_button]:focus-visible:ring-inset [&_button]:focus-visible:ring-forest-3 md:hidden"
        aria-label="Navegação no celular"
      >
        <button
          className={`grid place-content-center justify-items-center gap-0.5 text-xs font-bold transition-colors hover:bg-mint ${view === "explore" ? "text-action" : "text-copy"}`}
          onClick={explore}
          aria-current={view === "explore" ? "page" : undefined}
        >
          <Search aria-hidden="true" size={21} />
          Explorar
        </button>
        <button
          className={`grid place-content-center justify-items-center gap-0.5 text-xs font-bold transition-colors hover:bg-mint ${view === "bookings" ? "text-action" : "text-copy"}`}
          onClick={() => navigate("bookings")}
          aria-current={view === "bookings" ? "page" : undefined}
        >
          <CalendarDays aria-hidden="true" size={21} />
          Agenda
        </button>
        <button
          className={`grid place-content-center justify-items-center gap-0.5 text-xs font-bold transition-colors hover:bg-mint ${view === "professional" ? "text-action" : "text-copy"}`}
          onClick={openProfessional}
          aria-current={view === "professional" ? "page" : undefined}
        >
          <UserRound aria-hidden="true" size={21} />
          Profissional
        </button>
      </nav>
      {selected && !auth && (
        <BookingDialog
          key={selected.pro.id}
          professional={selected.pro}
          initialDay={selected.day ?? filters.day}
          initialSlot={selected.slot}
          neighborhood={filters.neighborhood}
          neighborhoods={initial.neighborhoods}
          schedules={schedules}
          busy={busy}
          viewer={initial.viewer}
          savedAddresses={initial.savedAddresses}
          rescheduleBookingId={selected.rescheduleBookingId}
          onClose={() => {
            clearPendingBookingIntent();
            setSelected(null);
          }}
          onAuth={(intent) => openAuth(intent)}
          onBooked={() => {
            clearPendingBookingIntent();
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
          wide
        >
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
            {galleryProfessional.gallery?.map((image) => (
              <div
                className="relative aspect-4/3 overflow-hidden rounded-xl bg-cream"
                key={image.id}
              >
                <Image
                  src={image.url}
                  alt={`Trabalho realizado por ${galleryProfessional.name}`}
                  fill
                  sizes="(max-width: 640px) calc(100vw - 66px), 300px"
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
      {editingProfile &&
        initial.viewer &&
        (hasProfessionalProfile ? (
          <ProfessionalProfileDialog
            viewer={initial.viewer}
            onClose={() => setEditingProfile(false)}
            onRefresh={refresh}
            onDeleteRequest={() => {
              setEditingProfile(false);
              setDeletingAccount(true);
            }}
          />
        ) : (
          <CustomerProfileDialog
            viewer={initial.viewer}
            onClose={() => setEditingProfile(false)}
            onRefresh={refresh}
            onDeleteRequest={() => {
              setEditingProfile(false);
              setDeletingAccount(true);
            }}
          />
        ))}
      {deletingAccount && (
        <AccountDeletionDialog onClose={() => setDeletingAccount(false)} />
      )}
      {help && (
        <Dialog title="Como funciona o Chamaí" onClose={() => setHelp(false)}>
          <div className="grid gap-5 p-5 sm:p-6">
            <p className="text-base leading-relaxed text-copy">
              O Chamaí conecta moradores de Brasília a profissionais que atendem
              em casa.
            </p>
            <ol className="grid list-decimal gap-4 rounded-2xl border border-line bg-cream p-5 pl-10 text-sm leading-relaxed text-copy marker:font-bold marker:text-forest">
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
            <div className="flex items-start gap-3 rounded-xl bg-mint p-4 text-sm leading-relaxed text-forest">
              <ShieldCheck className="shrink-0" size={22} aria-hidden="true" />
              <p>
                O preço mostrado é do serviço descrito. Nesta versão, o
                pagamento é combinado diretamente com o profissional.
              </p>
            </div>
            <p className="text-sm leading-relaxed text-copy">
              Os profissionais cadastram seus próprios serviços e agendas. O
              Chamaí ainda não oferece verificação de documentos nem pagamento
              online.
            </p>
            <button
              className="ui-button ui-button-primary"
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
