"use client";

import { LocateFixed, MapPin } from "lucide-react";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { ReverseGeocodeResult } from "@/modules/geocoding/types";

type MapState = "loading" | "ready" | "unavailable";
type LocationState = "idle" | "locating" | "denied";
type LookupState = "idle" | "loading" | "ready" | "not-found";
type AddressDetails = Omit<ReverseGeocodeResult, "regionCandidates"> & {
  region: string;
};
type AddressFields = {
  address: string;
  street: string;
  number: string;
  district: string;
  cityState: string;
  postalCode: string;
  region: string;
};

export type AddressSelection = {
  address: string;
  region: string;
  latitude?: number;
  longitude?: number;
};

const mapStyle =
  process.env.NEXT_PUBLIC_MAP_STYLE_URL ||
  "https://tiles.openfreemap.org/styles/bright";
const brasiliaCenter: [number, number] = [-47.882778, -15.793889];
const brasiliaZoom = 12;
const emptyAddressFields: AddressFields = {
  address: "",
  street: "",
  number: "",
  district: "",
  cityState: "",
  postalCode: "",
  region: "",
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function detectRegion(candidates: string[], regions: string[]) {
  const normalizedCandidates = candidates.map(normalize).filter(Boolean);
  const exact = regions.find((region) =>
    normalizedCandidates.includes(normalize(region)),
  );
  if (exact) return exact;

  const aliases = [
    {
      terms: ["asa norte", "asa sul", "vila planalto"],
      region: "Plano Piloto",
    },
    {
      terms: ["setor sudoeste", "setor octogonal", "sudoeste", "octogonal"],
      region: "Sudoeste/Octogonal",
    },
    { terms: ["guara i", "guara ii"], region: "Guará" },
    { terms: ["cruzeiro novo", "cruzeiro velho"], region: "Cruzeiro" },
    {
      terms: ["cidade estrutural", "estrutural"],
      region: "SCIA/Estrutural",
    },
    {
      terms: ["sol nascente", "por do sol"],
      region: "Sol Nascente/Pôr do Sol",
    },
  ];
  const alias = aliases.find(({ terms }) =>
    terms.some((term) => normalizedCandidates.includes(normalize(term))),
  );
  if (alias) {
    return regions.find(
      (region) => normalize(region) === normalize(alias.region),
    );
  }

  return regions.find((region) => {
    const normalizedRegion = normalize(region);
    return normalizedCandidates.some(
      (candidate) =>
        candidate.includes(normalizedRegion) ||
        normalizedRegion.includes(candidate),
    );
  });
}

function addressDetails(
  result: ReverseGeocodeResult,
  regions: string[],
): AddressDetails {
  const { regionCandidates, ...address } = result;
  return {
    ...address,
    region: detectRegion(regionCandidates, regions) || "",
  };
}

function fieldsFromAddressDetails(details: AddressDetails): AddressFields {
  return {
    address: details.formattedAddress,
    street: details.street,
    number: details.number,
    district: details.district,
    cityState: `${details.city}/${details.state}`,
    postalCode: details.postalCode,
    region: details.region,
  };
}

function composeAddress(fields: AddressFields) {
  return [
    fields.street,
    fields.number,
    fields.district,
    fields.cityState,
    fields.postalCode,
  ]
    .map((value) => value.trim())
    .filter(Boolean)
    .join(", ");
}

export function AddressMap({
  regions,
  servedRegions,
  onAddressSelect,
  initialSelection,
}: {
  regions: string[];
  servedRegions: string[];
  onAddressSelect: (selection: AddressSelection | null) => void;
  initialSelection?: AddressSelection;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const locateRef = useRef<() => void>(() => undefined);
  const onAddressSelectRef = useRef(onAddressSelect);
  const regionsRef = useRef(regions);
  const [mapState, setMapState] = useState<MapState>("loading");
  const [locationState, setLocationState] = useState<LocationState>("idle");
  const [lookupState, setLookupState] = useState<LookupState>("idle");
  const [addressFields, setAddressFields] = useState<AddressFields>(() =>
    initialSelection
      ? {
          ...emptyAddressFields,
          address: initialSelection.address,
          region: initialSelection.region,
        }
      : emptyAddressFields,
  );
  const [coordinates, setCoordinates] = useState<{
    latitude: number;
    longitude: number;
  } | null>(() =>
    initialSelection?.latitude !== undefined &&
    initialSelection.longitude !== undefined
      ? {
          latitude: initialSelection.latitude,
          longitude: initialSelection.longitude,
        }
      : null,
  );

  useEffect(() => {
    onAddressSelectRef.current = onAddressSelect;
    regionsRef.current = regions;
  }, [onAddressSelect, regions]);

  useEffect(() => {
    if (!mapRef.current) return;
    const mapElement = mapRef.current;
    let active = true;
    let isReady = false;
    let shouldLookUpAddress = false;
    let lookupTimer: number | undefined;
    let requestSequence = 0;
    let requestController: AbortController | undefined;
    let removeMap = () => undefined;

    void import("maplibre-gl")
      .then(({ Map, NavigationControl, setWorkerUrl }) => {
        if (!active) return;
        setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
        const map = new Map({
          container: mapElement,
          style: mapStyle,
          center: brasiliaCenter,
          zoom: brasiliaZoom,
        });
        map.addControl(
          new NavigationControl({ showCompass: false }),
          "bottom-right",
        );

        const beginSelection = () => {
          shouldLookUpAddress = true;
          requestSequence += 1;
          window.clearTimeout(lookupTimer);
          requestController?.abort();
          setAddressFields(emptyAddressFields);
          setCoordinates(null);
          setLookupState("loading");
          onAddressSelectRef.current(null);
        };

        const reverseGeocode = async (location: {
          lat: number;
          lng: number;
        }) => {
          const sequence = ++requestSequence;
          requestController?.abort();
          requestController = new AbortController();
          try {
            const response = await fetch("/api/geocode/reverse", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                lat: Number(location.lat.toFixed(5)),
                lng: Number(location.lng.toFixed(5)),
              }),
              signal: requestController.signal,
            });
            if (!response.ok) throw new Error("Address not found.");
            const result = (await response.json()) as ReverseGeocodeResult;
            if (!active || sequence !== requestSequence) return;
            const nextDetails = addressDetails(result, regionsRef.current);
            const fields = fieldsFromAddressDetails(nextDetails);
            setAddressFields(fields);
            setCoordinates({
              latitude: Number(location.lat.toFixed(6)),
              longitude: Number(location.lng.toFixed(6)),
            });
            setLookupState("ready");
            onAddressSelectRef.current({
              address: fields.address,
              region: fields.region,
              latitude: Number(location.lat.toFixed(6)),
              longitude: Number(location.lng.toFixed(6)),
            });
          } catch (error) {
            if (
              !active ||
              sequence !== requestSequence ||
              (error instanceof DOMException && error.name === "AbortError")
            ) {
              return;
            }
            setAddressFields(emptyAddressFields);
            setCoordinates(null);
            setLookupState("not-found");
            onAddressSelectRef.current(null);
          }
        };

        const selectCenter = (position: { lat: number; lng: number }) => {
          beginSelection();
          map.flyTo({
            center: [position.lng, position.lat],
            zoom: 17,
            essential: false,
          });
        };

        const locate = () => {
          if (!navigator.geolocation) {
            setLocationState("denied");
            return;
          }
          setLocationState("locating");
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
              if (!active) return;
              setLocationState("idle");
              selectCenter({ lat: coords.latitude, lng: coords.longitude });
            },
            () => {
              if (active) setLocationState("denied");
            },
            {
              enableHighAccuracy: true,
              timeout: 10_000,
              maximumAge: 300_000,
            },
          );
        };
        locateRef.current = locate;

        const markMapAsReady = () => {
          if (!active || isReady) return;
          isReady = true;
          setMapState("ready");
          window.requestAnimationFrame(() => map.resize());
        };
        map.on("movestart", beginSelection);
        map.on("click", (event) => {
          beginSelection();
          map.easeTo({ center: event.lngLat, duration: 250 });
        });
        map.on("moveend", () => {
          if (!shouldLookUpAddress) return;
          shouldLookUpAddress = false;
          const center = map.getCenter();
          lookupTimer = window.setTimeout(() => {
            void reverseGeocode({ lat: center.lat, lng: center.lng });
          }, 1_100);
        });
        map.once("style.load", markMapAsReady);
        map.once("load", markMapAsReady);

        const loadingTimeout = window.setTimeout(() => {
          if (!active || isReady) return;
          if (map.isStyleLoaded()) {
            markMapAsReady();
            return;
          }
          setMapState("unavailable");
        }, 15_000);

        removeMap = () => {
          window.clearTimeout(loadingTimeout);
          map.remove();
        };
      })
      .catch(() => {
        if (active) setMapState("unavailable");
      });

    return () => {
      active = false;
      requestSequence += 1;
      window.clearTimeout(lookupTimer);
      requestController?.abort();
      removeMap();
    };
  }, []);

  const regionIsServed = Boolean(
    addressFields.region && servedRegions.includes(addressFields.region),
  );
  const emptyFieldPlaceholder = () => {
    if (mapState === "unavailable") return "Indisponível";
    if (lookupState === "loading") return "Buscando…";
    if (lookupState === "not-found") return "Não identificado";
    return "Marque o local no mapa";
  };

  function updateAddressField(field: keyof AddressFields, value: string) {
    setAddressFields((current) => {
      const next = { ...current, [field]: value };
      if (field !== "address") next.address = composeAddress(next);
      const address = next.address.trim();
      const region = next.region.trim();
      onAddressSelectRef.current(
        address && region
          ? {
              address,
              region,
              latitude: coordinates?.latitude,
              longitude: coordinates?.longitude,
            }
          : null,
      );
      return next;
    });
  }

  return (
    <div className="grid gap-4">
      <div className="rounded-xl bg-cream p-3 text-sm text-forest">
        <strong>1. Posicione o pin na sua residência</strong>
        <p className="mt-1 font-normal text-muted">
          O mapa abre em Brasília, DF. Arraste-o ou toque no local exato para
          preencher o endereço automaticamente.
        </p>
      </div>

      <div className="relative h-80 overflow-hidden rounded-xl border border-line bg-[#f2f3f0] shadow-soft">
        <div
          aria-label="Mapa de Brasília, Distrito Federal. Use os controles do mapa para preencher os campos de endereço."
          className="h-full w-full"
          ref={mapRef}
        />
        {mapState === "loading" && (
          <span className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-paper text-sm text-muted">
            Carregando mapa…
          </span>
        )}
        {mapState === "unavailable" && (
          <span className="absolute inset-0 z-10 grid place-items-center bg-paper px-4 text-center text-sm text-muted">
            O mapa está temporariamente indisponível. Tente novamente mais
            tarde.
          </span>
        )}
        {mapState === "ready" && (
          <>
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-full drop-shadow-lg">
              <MapPin
                aria-hidden="true"
                className="size-11 fill-coral text-coral-dark"
                strokeWidth={2.5}
              />
            </div>
            <button
              className="absolute right-3 top-3 z-10 inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 text-xs font-bold text-forest shadow-soft transition hover:bg-mint disabled:cursor-wait disabled:opacity-70"
              type="button"
              disabled={locationState === "locating"}
              onClick={() => locateRef.current()}
            >
              <LocateFixed aria-hidden="true" size={16} />
              {locationState === "locating"
                ? "Localizando…"
                : "Minha localização"}
            </button>
          </>
        )}
      </div>

      <div aria-live="polite" className="text-sm">
        {lookupState === "loading" && (
          <p className="rounded-lg bg-cream p-3 text-muted">
            Buscando o endereço deste ponto…
          </p>
        )}
        {lookupState === "not-found" && (
          <p className="rounded-lg bg-[#fff4d6] p-3 text-[#8a6510]">
            Não encontramos um endereço nesse ponto. Aproxime o mapa e mova o
            pin para a entrada da residência.
          </p>
        )}
        {locationState === "denied" && lookupState === "idle" && (
          <p className="rounded-lg bg-[#fff4d6] p-3 text-[#8a6510]">
            Mova o mapa manualmente ou permita o acesso à sua localização.
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-bold text-forest sm:col-span-2">
          Endereço
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 font-normal text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            onChange={(event) =>
              updateAddressField("address", event.target.value)
            }
            placeholder={emptyFieldPlaceholder()}
            value={addressFields.address}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Logradouro
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 font-normal text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            onChange={(event) =>
              updateAddressField("street", event.target.value)
            }
            placeholder={emptyFieldPlaceholder()}
            value={addressFields.street}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Número
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 font-normal text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            onChange={(event) =>
              updateAddressField("number", event.target.value)
            }
            placeholder={emptyFieldPlaceholder()}
            value={addressFields.number}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Bairro
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 font-normal text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            onChange={(event) =>
              updateAddressField("district", event.target.value)
            }
            placeholder={emptyFieldPlaceholder()}
            value={addressFields.district}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Cidade/UF
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 font-normal text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            onChange={(event) =>
              updateAddressField("cityState", event.target.value)
            }
            placeholder={emptyFieldPlaceholder()}
            value={addressFields.cityState}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          CEP
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 font-normal text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            onChange={(event) =>
              updateAddressField("postalCode", event.target.value)
            }
            placeholder={emptyFieldPlaceholder()}
            value={addressFields.postalCode}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Região Administrativa
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 font-normal text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            onChange={(event) =>
              updateAddressField("region", event.target.value)
            }
            placeholder={emptyFieldPlaceholder()}
            value={addressFields.region}
          />
        </label>
      </div>

      {addressFields.address && addressFields.region && regionIsServed && (
        <p className="inline-flex items-start gap-2 rounded-lg bg-mint p-3 text-sm text-forest">
          <MapPin className="mt-0.5 shrink-0" size={16} />
          Endereço dentro da área atendida pelo profissional.
        </p>
      )}
      {addressFields.address && !regionIsServed && (
        <p className="rounded-lg bg-[#f9e5df] p-3 text-sm text-[#7d3e32]">
          Este profissional não atende a Região Administrativa do local marcado.
          Escolha outro profissional ou ajuste o pin.
        </p>
      )}
      <p className="text-xs font-normal text-muted">
        Dados de mapa e endereço:{" "}
        <a
          className="font-bold underline underline-offset-3 hover:text-forest"
          href="https://www.openstreetmap.org/copyright"
          rel="noreferrer"
          target="_blank"
        >
          © contribuidores do OpenStreetMap
        </a>
        .
      </p>
    </div>
  );
}
