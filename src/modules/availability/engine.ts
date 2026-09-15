import type {
  BusyInterval,
  Professional,
  Schedule,
} from "../marketplace/types";

export const TIMEZONE = "America/Sao_Paulo";
export const LEAD_MINUTES = 120;
export const HORIZON_DAYS = 60;

export function localDate(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00-03:00`);
  date.setUTCDate(date.getUTCDate() + days);
  return localDate(date);
}

export function atMinute(day: string, minute: number): Date {
  // O MVP atende somente Brasília, UTC-3. A agenda recorrente é em hora local.
  const date = new Date(`${day}T00:00:00-03:00`);
  return new Date(date.getTime() + minute * 60_000);
}

export function overlaps(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function availableSlots(
  pro: Professional,
  day: string,
  schedules: Schedule[],
  busy: BusyInterval[],
  now = new Date(),
): string[] {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    day < localDate(now) ||
    day > addDays(localDate(now), HORIZON_DAYS)
  )
    return [];
  const weekday = new Date(`${day}T12:00:00-03:00`).getUTCDay();
  const windows = schedules.filter(
    (s) => s.professionalId === pro.professionalId && s.weekday === weekday,
  );
  const occupied = busy.filter((b) => b.professionalId === pro.professionalId);
  const result = new Set<string>();
  for (const window of windows) {
    for (
      let minute = window.start;
      minute + pro.duration <= window.end;
      minute += pro.duration
    ) {
      const start = atMinute(day, minute).getTime();
      const endWithTravel = start + (pro.duration + pro.buffer) * 60_000;
      if (start < now.getTime() + LEAD_MINUTES * 60_000) continue;
      if (
        occupied.some((b) =>
          overlaps(
            start,
            endWithTravel,
            Date.parse(b.start),
            Date.parse(b.end),
          ),
        )
      )
        continue;
      result.add(new Date(start).toISOString());
    }
  }
  return [...result].sort();
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    day: "numeric",
    month: "long",
  }).format(new Date(iso.length === 10 ? `${iso}T12:00:00-03:00` : iso));
}

export function money(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function durationLabel(minutes: number): string {
  return minutes % 60 === 0
    ? `${minutes / 60}h`
    : `${Math.floor(minutes / 60)}h${minutes % 60}`;
}
