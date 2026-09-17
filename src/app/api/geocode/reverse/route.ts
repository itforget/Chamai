import { z } from "zod";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@/lib/supabase/server";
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
const maximumPendingRequests = 8;
const requestDeadlineMs = 15_000;
const maximumBodyBytes = 1_024;
const rateLimitWindowMs = 60_000;
const requestsPerWindow = 20;
const maximumRateLimitEntries = 2_000;
const rateLimits = new Map<string, { expiresAt: number; count: number }>();
const pendingRequests = new Map<string, Promise<ReverseGeocodeResult>>();
type AddressTask = { run: () => Promise<void>; signal: AbortSignal };
const requestQueue: AddressTask[] = [];
let processingQueue = false;
let lastRequestAt = 0;

class GeocodingError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function consumeRequestAllowance(userId: string) {
  const now = Date.now();
  for (const [key, value] of rateLimits) {
    if (value.expiresAt <= now) rateLimits.delete(key);
  }
  const current = rateLimits.get(userId);
  if (current) {
    if (current.count >= requestsPerWindow)
      throw new GeocodingError("Muitas consultas. Aguarde um minuto.", 429);
    current.count += 1;
  } else {
    if (rateLimits.size >= maximumRateLimitEntries)
      throw new GeocodingError("Consulta indisponível. Tente novamente.", 503);
    rateLimits.set(userId, { expiresAt: now + rateLimitWindowMs, count: 1 });
  }
}

async function readCoordinates(request: Request) {
  if (!request.body) throw new GeocodingError("Coordenadas inválidas.", 400);
  const reader = request.body.getReader();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const read = async () => {
      let bytes = 0;
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maximumBodyBytes)
          throw new GeocodingError("Solicitação muito grande.", 413);
        chunks.push(value);
      }
      const body = new Uint8Array(bytes);
      let offset = 0;
      for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return JSON.parse(new TextDecoder().decode(body));
    };
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          reject(new GeocodingError("A solicitação demorou demais.", 408));
          void reader.cancel().catch(() => undefined);
        }, 5_000);
      }),
    ]);
  } catch (error) {
    if (error instanceof GeocodingError) throw error;
    throw new GeocodingError("Coordenadas inválidas.", 400);
  } finally {
    clearTimeout(timeout);
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function cacheKey(lat: number, lng: number) {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

async function fetchAddress(lat: number, lng: number, signal: AbortSignal) {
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
    await delay(minimumRequestIntervalMs - elapsed, undefined, { signal });
  }
  signal.throwIfAborted();
  lastRequestAt = Date.now();

  const response = await fetch(endpoint, {
    headers: {
      Accept: "application/json",
      "Accept-Language": "pt-BR",
      "User-Agent": "Chamai/0.1 (+https://chamaibr.com.br)",
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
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

async function processQueue() {
  if (processingQueue) return;
  processingQueue = true;
  try {
    while (requestQueue.length) {
      const task = requestQueue.shift()!;
      if (!task.signal.aborted) await task.run();
    }
  } finally {
    processingQueue = false;
  }
}

function queueAddressRequest(lat: number, lng: number) {
  const key = cacheKey(lat, lng);
  const pending = pendingRequests.get(key);
  if (pending) return pending;
  if (pendingRequests.size >= maximumPendingRequests)
    throw new GeocodingError(
      "Muitas consultas em andamento. Tente novamente.",
      503,
    );

  const controller = new AbortController();
  let task: AddressTask;
  let timeout: ReturnType<typeof setTimeout>;
  const promise = new Promise<ReverseGeocodeResult>((resolve, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      const index = requestQueue.indexOf(task);
      if (index !== -1) requestQueue.splice(index, 1);
      reject(
        new GeocodingError("A consulta demorou demais. Tente novamente.", 504),
      );
    }, requestDeadlineMs);
    task = {
      signal: controller.signal,
      run: async () => {
        try {
          const value = await fetchAddress(lat, lng, controller.signal);
          controller.signal.throwIfAborted();
          if (cache.size >= 500) {
            const oldest = cache.keys().next().value;
            if (oldest) cache.delete(oldest);
          }
          cache.set(key, { expiresAt: Date.now() + cacheDurationMs, value });
          resolve(value);
        } catch (error) {
          reject(error);
        }
      },
    };
    requestQueue.push(task);
  }).finally(() => {
    clearTimeout(timeout);
    pendingRequests.delete(key);
  });
  pendingRequests.set(key, promise);
  void processQueue();
  return promise;
}

export async function POST(request: Request) {
  try {
    const client = await createClient();
    if (!client)
      throw new GeocodingError("Consulta indisponível. Tente novamente.", 503);
    const {
      data: { user },
      error,
    } = await client.auth.getUser();
    if (error || !user)
      throw new GeocodingError(
        "Entre na sua conta para consultar o endereço.",
        401,
      );
    consumeRequestAllowance(user.id);
    if (
      request.headers
        .get("Content-Type")
        ?.split(";")[0]
        .trim()
        .toLowerCase() !== "application/json"
    )
      throw new GeocodingError("Envie as coordenadas em JSON.", 415);
    const coordinates = coordinatesSchema.safeParse(
      await readCoordinates(request),
    );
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

    return Response.json(value, {
      headers: { "Cache-Control": "private, max-age=86400" },
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    )
      return Response.json(
        { error: "A consulta demorou demais. Tente novamente." },
        { status: 504, headers: { "Cache-Control": "no-store" } },
      );
    if (error instanceof GeocodingError)
      return Response.json(
        { error: error.message },
        {
          status: error.status,
          headers: {
            "Cache-Control": "no-store",
            ...(error.status === 429 || error.status === 503
              ? { "Retry-After": "60" }
              : {}),
          },
        },
      );
    return Response.json(
      { error: "Não foi possível localizar esse endereço." },
      { status: 502 },
    );
  }
}
