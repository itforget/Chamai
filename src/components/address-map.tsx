"use client";

import { LocateFixed, MapPin } from "lucide-react";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";

type LocationState = "idle" | "locating" | "located" | "denied";

export function AddressMap({
  address,
  onAddressChange,
}: {
  address: string;
  onAddressChange: (address: string) => void;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const locateRef = useRef<() => void>(() => undefined);
  const [mapState, setMapState] = useState<"loading" | "ready" | "unavailable">(
    "loading",
  );
  const [locationState, setLocationState] = useState<LocationState>("idle");
  const [hasPoint, setHasPoint] = useState(false);

  useEffect(() => {
    if (!mapRef.current) return;
    let active = true;
    let destroy: (() => void) | undefined;

    void import("maplibre-gl")
      .then(({ Map, Marker, NavigationControl }) => {
        if (!active || !mapRef.current) return;
        let isReady = false;
        const map = new Map({
          container: mapRef.current,
          style: "https://tiles.openfreemap.org/styles/bright",
          center: [-47.882778, -15.793889],
          zoom: 10.5,
        });
        map.addControl(
          new NavigationControl({ showCompass: false }),
          "bottom-right",
        );
        const marker = new Marker({ color: "#ee7856" });
        const selectPoint = (selected: { lat: number; lng: number }) => {
          marker.setLngLat([selected.lng, selected.lat]).addTo(map);
          setHasPoint(true);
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
              const selected = {
                lat: coords.latitude,
                lng: coords.longitude,
              };
              selectPoint(selected);
              map.flyTo({ center: [selected.lng, selected.lat], zoom: 16 });
              setLocationState("located");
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
          locate();
        };
        map.on("click", (event) => {
          selectPoint({ lat: event.lngLat.lat, lng: event.lngLat.lng });
          setLocationState("located");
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

        destroy = () => {
          window.clearTimeout(loadingTimeout);
          map.remove();
        };
      })
      .catch(() => setMapState("unavailable"));

    return () => {
      active = false;
      destroy?.();
    };
  }, []);

  return (
    <div className="grid gap-3">
      <input
        className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
        name="address"
        required
        minLength={8}
        maxLength={300}
        value={address}
        onChange={(event) => onAddressChange(event.target.value)}
        placeholder="Quadra, bloco, número e complemento"
        autoComplete="street-address"
      />
      <div className="relative h-72 overflow-hidden rounded-xl border border-line bg-[#f2f3f0] shadow-soft">
        <div className="absolute inset-0" ref={mapRef} />
        {mapState === "loading" && (
          <span className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-paper text-sm text-muted">
            Carregando mapa…
          </span>
        )}
        {mapState === "unavailable" && (
          <span className="absolute inset-0 z-10 grid place-items-center bg-paper px-4 text-center text-sm text-muted">
            O mapa está indisponível. Informe o endereço no campo acima.
          </span>
        )}
        {mapState === "ready" && (
          <button
            className="absolute right-3 top-3 z-10 inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-paper px-3 py-2 text-xs font-bold text-forest shadow-soft transition hover:bg-mint disabled:cursor-wait disabled:opacity-70"
            type="button"
            disabled={locationState === "locating"}
            onClick={() => locateRef.current()}
          >
            <LocateFixed size={16} />
            {locationState === "locating"
              ? "Localizando…"
              : "Minha localização"}
          </button>
        )}
      </div>
      {hasPoint && (
        <p className="inline-flex items-start gap-2 rounded-lg bg-mint p-3 text-sm text-forest">
          <MapPin className="mt-0.5 shrink-0" size={16} />
          Local marcado no mapa. Confirme o endereço e a RA antes de agendar.
        </p>
      )}
      {locationState === "denied" && (
        <p className="rounded-lg bg-[#fff4d6] p-3 text-xs text-[#8a6510]">
          Não foi possível acessar sua localização. Autorize a localização no
          navegador ou toque diretamente no mapa.
        </p>
      )}
      <p className="text-xs text-muted">
        Ajuste o pin tocando no mapa. Digite o endereço completo e confirme a
        Região Administrativa.
      </p>
    </div>
  );
}
