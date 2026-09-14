import { z } from "zod";
import type { ReverseGeocodeResult } from "@/modules/geocoding/types";

const coordinatesSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

const geocodingSchema = z.object({
  label: z.string().min(1),
  type: z.string().optional(),
  name: z.string().nullish(),
  housenumber: z.string().nullish(),
  street: z.string().nullish(),
  locality: z.string().nullish(),
  district: z.string().nullish(),
  city: z.string().nullish(),
  county: z.string().nullish(),
  state: z.string().nullish(),
  postcode: z.string().nullish(),
  country: z.string().nullish(),
  country_code: z.string().nullish(),
  admin: z.record(z.string(), z.string()).optional(),
});

const responseSchema = z.object({
  features: z
    .array(
      z.object({
        properties: z.object({ geocoding: geocodingSchema }),
      }),
    )
    .min(1),
});

const cache = new Map<
  string,
  { expiresAt: number; value: ReverseGeocodeResult }
>();
const cacheDurationMs = 7 * 24 * 60 * 60 * 1_000;
const minimumRequestIntervalMs = 1_050;
let requestQueue = Promise.resolve();
let lastRequestAt = 0;

function cacheKey(lat: number, lng: number) {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function fetchAddress(lat: number, lng: number) {
  const baseUrl =
    process.env.GEOCODING_BASE_URL || "https://nominatim.openstreetmap.org";
  const endpoint = new URL("reverse", `${baseUrl.replace(/\/+$/, "")}/`);
  endpoint.searchParams.set("format", "geocodejson");
  endpoint.searchParams.set("lat", lat.toFixed(5));
  endpoint.searchParams.set("lon", lng.toFixed(5));
  endpoint.searchParams.set("zoom", "18");
  endpoint.searchParams.set("addressdetails", "1");
  endpoint.searchParams.set("layer", "address");

  const elapsed = Date.now() - lastRequestAt;
  if (elapsed < minimumRequestIntervalMs) {
    await wait(minimumRequestIntervalMs - elapsed);
  }
  lastRequestAt = Date.now();

  const response = await fetch(endpoint, {
    headers: {
      Accept: "application/json",
      "Accept-Language": "pt-BR",
      "User-Agent": "Chamai/0.1 (+https://chamaibr.com.br)",
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Geocoding failed: ${response.status}`);

  const parsed = responseSchema.parse(await response.json());
  const address = parsed.features[0].properties.geocoding;
  const state = address.state?.toLocaleLowerCase("pt-BR");
  if (
    address.country_code?.toLocaleLowerCase("pt-BR") !== "br" ||
    (state !== "distrito federal" && state !== "df")
  ) {
    throw new Error("Address outside Distrito Federal.");
  }
  const street =
    address.street ||
    (address.type === "street" ? address.name : null) ||
    address.name ||
    "Não identificado";
  const district = address.locality || address.district || "Não identificado";
  const city =
    address.city === "Plano Piloto"
      ? "Brasília"
      : address.city || address.county || "Brasília";
  const regionCandidates = [
    address.locality,
    address.district,
    address.city,
    address.county,
    ...(address.admin ? Object.values(address.admin) : []),
  ].filter((value): value is string => Boolean(value));

  return {
    formattedAddress: address.label.replace(/, Brasil$/i, ""),
    street,
    number: address.housenumber || "Sem número",
    district,
    city,
    state: "DF",
    postalCode: address.postcode || "Não identificado",
    regionCandidates,
  } satisfies ReverseGeocodeResult;
}

async function queueAddressRequest(lat: number, lng: number) {
  const task = requestQueue.then(() => fetchAddress(lat, lng));
  requestQueue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

export async function POST(request: Request) {
  try {
    const coordinates = coordinatesSchema.safeParse(await request.json());
    if (!coordinates.success) {
      return Response.json(
        { error: "Coordenadas inválidas." },
        { status: 400 },
      );
    }

    const { lat, lng } = coordinates.data;
    const key = cacheKey(lat, lng);
    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return Response.json(cached.value, {
        headers: { "Cache-Control": "private, max-age=86400" },
      });
    }

    const value = await queueAddressRequest(lat, lng);
    if (cache.size >= 500) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(key, { expiresAt: Date.now() + cacheDurationMs, value });

    return Response.json(value, {
      headers: { "Cache-Control": "private, max-age=86400" },
    });
  } catch {
    return Response.json(
      { error: "Não foi possível localizar esse endereço." },
      { status: 502 },
    );
  }
}
