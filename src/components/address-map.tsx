"use client";

import { MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function AddressMap({
  address,
  onAddressChange,
}: {
  address: string;
  onAddressChange: (address: string) => void;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "unavailable">(
    "loading",
  );
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (!mapRef.current) return;
    let active = true;
    let destroy: (() => void) | undefined;

    void import("maplibre-gl")
      .then(({ Map, Marker }) => {
        if (!active || !mapRef.current) return;
        const map = new Map({
          container: mapRef.current,
          style: "https://tiles.openfreemap.org/styles/liberty",
          center: [-47.882778, -15.793889],
          zoom: 10.5,
        });
        const markerElement = document.createElement("div");
        markerElement.className =
          "grid size-10 place-items-center rounded-full border-4 border-paper bg-coral text-white shadow-soft";
        markerElement.setAttribute("aria-label", "Local marcado no mapa");
        markerElement.textContent = "●";
        const marker = new Marker({ element: markerElement });
        map.on("click", (event) => {
          const selected = { lat: event.lngLat.lat, lng: event.lngLat.lng };
          marker.setLngLat([selected.lng, selected.lat]).addTo(map);
          setPoint(selected);
        });
        map.on("load", () => setState("ready"));
        map.on("error", () => setState("unavailable"));
        destroy = () => map.remove();
      })
      .catch(() => setState("unavailable"));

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
      <div
        className="relative h-60 overflow-hidden rounded-xl border border-line [&_.maplibregl-canvas]:absolute [&_.maplibregl-canvas]:inset-0 [&_.maplibregl-ctrl-bottom-right]:absolute [&_.maplibregl-ctrl-bottom-right]:bottom-1 [&_.maplibregl-ctrl-bottom-right]:right-1 [&_.maplibregl-ctrl-attrib]:rounded [&_.maplibregl-ctrl-attrib]:bg-paper/90 [&_.maplibregl-ctrl-attrib]:px-1 [&_.maplibregl-ctrl-attrib]:text-[10px] [&_.maplibregl-ctrl-attrib]:text-muted"
        ref={mapRef}
      >
        {state === "loading" && (
          <span className="grid h-full place-items-center text-sm text-muted">
            Carregando mapa…
          </span>
        )}
        {state === "unavailable" && (
          <span className="grid h-full place-items-center px-4 text-center text-sm text-muted">
            O mapa está indisponível. Informe o endereço no campo acima.
          </span>
        )}
      </div>
      {point && (
        <p className="inline-flex items-start gap-2 rounded-lg bg-mint p-3 text-sm text-forest">
          <MapPin className="mt-0.5 shrink-0" size={16} />
          Local marcado no mapa. Confirme o endereço e a RA antes de agendar.
        </p>
      )}
      <p className="text-xs text-muted">
        O mapa é uma referência visual. Digite o endereço completo e confirme a
        Região Administrativa.
      </p>
    </div>
  );
}
