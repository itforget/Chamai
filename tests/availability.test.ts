import { describe, expect, it } from "vitest";
import {
  availableSlots,
  formatTime,
  overlaps,
} from "@/modules/availability/engine";
import type { Professional, Schedule } from "@/modules/marketplace/types";

const professional: Professional = {
  id: "pro-1",
  professionalId: "professional-1",
  name: "Profissional",
  category: "limpeza_organizacao",
  serviceType: "faxineira_diarista",
  title: "Limpeza de 4 horas",
  bio: "Serviço de limpeza residencial para testar a disponibilidade.",
  neighborhoods: ["Plano Piloto"],
  price: 18000,
  duration: 240,
  buffer: 60,
  status: "active",
  rating: 5,
  reviewCount: 1,
  initials: "PR",
};

const mondaySchedule: Schedule[] = [
  {
    professionalId: professional.professionalId,
    weekday: 1,
    start: 480,
    end: 1080,
  },
];

describe("motor de disponibilidade", () => {
  it("oferece somente inícios nos quais todo o serviço cabe na jornada", () => {
    const slots = availableSlots(
      professional,
      "2026-09-14",
      mondaySchedule,
      [],
      new Date("2026-09-10T12:00:00-03:00"),
    );

    expect(slots.map(formatTime)).toEqual([
      "08:00",
      "08:30",
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
      "12:00",
      "12:30",
      "13:00",
      "13:30",
      "14:00",
    ]);
  });

  it("considera a margem de deslocamento ao testar conflitos", () => {
    const slots = availableSlots(
      { ...professional, duration: 60, buffer: 60 },
      "2026-09-14",
      mondaySchedule,
      [
        {
          id: "busy-1",
          professionalId: professional.professionalId,
          start: "2026-09-14T15:00:00.000Z",
          end: "2026-09-14T17:00:00.000Z",
        },
      ],
      new Date("2026-09-10T12:00:00-03:00"),
    ).map(formatTime);

    expect(slots).toContain("10:00");
    expect(slots).not.toContain("10:30");
    expect(slots).not.toContain("11:00");
    expect(slots).not.toContain("12:00");
    expect(slots).toContain("14:00");
  });

  it("trata intervalos adjacentes como não sobrepostos", () => {
    expect(overlaps(8, 10, 10, 12)).toBe(false);
    expect(overlaps(8, 11, 10, 12)).toBe(true);
  });

  it("aplica antecedência mínima de duas horas", () => {
    const slots = availableSlots(
      { ...professional, duration: 60, buffer: 0 },
      "2026-09-14",
      mondaySchedule,
      [],
      new Date("2026-09-14T07:15:00-03:00"),
    ).map(formatTime);

    expect(slots).not.toContain("09:00");
    expect(slots).toContain("09:30");
  });
});
