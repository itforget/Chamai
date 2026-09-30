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
  it("oferece inícios separados pela duração do serviço", () => {
    const slots = availableSlots(
      professional,
      "2026-09-14",
      mondaySchedule,
      [],
      new Date("2026-09-10T12:00:00-03:00"),
    );

    expect(slots.map(formatTime)).toEqual(["08:00", "12:00"]);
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
          kind: "booking",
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

  it("permite horários futuros no mesmo dia sem antecedência mínima", () => {
    const slots = availableSlots(
      { ...professional, duration: 60, buffer: 0 },
      "2026-09-14",
      mondaySchedule,
      [],
      new Date("2026-09-14T07:15:00-03:00"),
    ).map(formatTime);

    expect(slots).toContain("08:00");
    expect(slots).toContain("09:00");
    expect(slots).toContain("10:00");
  });

  it.each([
    ["2026-09-14T17:00:00-03:00", true],
    ["2026-09-14T17:59:59.999-03:00", true],
    ["2026-09-14T18:00:00-03:00", false],
    ["2026-09-14T18:01:00-03:00", false],
  ])(
    "remove o início das 18h somente quando chega o horário (%s)",
    (now, expected) => {
      const slots = availableSlots(
        { ...professional, duration: 60, buffer: 0 },
        "2026-09-14",
        [{ ...mondaySchedule[0], end: 1140 }],
        [],
        new Date(now),
      ).map(formatTime);

      expect(slots.includes("18:00")).toBe(expected);
    },
  );
});
