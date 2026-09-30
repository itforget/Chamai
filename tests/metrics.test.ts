import { describe, expect, it } from "vitest";
import {
  durationMetric,
  professionalMetrics,
} from "@/modules/marketplace/metrics";
import type { Booking } from "@/modules/marketplace/types";

function booking(overrides: Partial<Booking>): Booking {
  return {
    id: crypto.randomUUID(),
    professionalId: "pro-1",
    customerId: "client-1",
    professionalName: "Ana Paula",
    serviceTitle: "Limpeza residencial",
    start: "2026-09-05T12:00:00.000Z",
    end: "2026-09-05T16:00:00.000Z",
    price: 18000,
    neighborhood: "Asa Norte",
    address: "Endereço de teste",
    notes: "",
    status: "completed",
    createdAt: "2026-09-01T12:00:00.000Z",
    updatedAt: "2026-09-05T16:00:00.000Z",
    ...overrides,
  };
}

describe("professionalMetrics", () => {
  it("calcula indicadores do período e ignora atendimentos antigos", () => {
    const metrics = professionalMetrics(
      [
        booking({ rating: 5 }),
        booking({
          start: "2026-08-20T12:00:00.000Z",
          end: "2026-08-20T14:00:00.000Z",
          rating: 3,
        }),
        booking({
          start: "2026-09-02T12:00:00.000Z",
          end: "2026-09-02T13:00:00.000Z",
          status: "cancelled",
        }),
        booking({
          start: "2026-09-12T12:00:00.000Z",
          end: "2026-09-12T16:00:00.000Z",
          status: "confirmed",
        }),
        booking({
          start: "2026-07-01T12:00:00.000Z",
          end: "2026-07-01T16:00:00.000Z",
          createdAt: "2026-07-01T16:00:00.000Z",
          updatedAt: "2026-07-01T16:00:00.000Z",
        }),
      ],
      new Date("2026-09-10T12:00:00.000Z"),
    );

    expect(metrics).toEqual({
      attendedLast30Days: 2,
      requestsLast30Days: 4,
      confirmedLast30Days: 3,
      declinedLast30Days: 1,
      estimatedRevenueLast30Days: 36000,
      completionRate: 67,
      averageRating: 4,
      averageDurationMinutes: 180,
      upcomingNext7Days: 1,
      cancellationsLast30Days: 1,
      reviewsLast30Days: 2,
    });
  });

  it("conta atendimento concluído hoje mesmo quando estava agendado para o futuro", () => {
    const metrics = professionalMetrics(
      [
        booking({
          start: "2026-09-20T12:00:00.000Z",
          end: "2026-09-20T14:00:00.000Z",
          updatedAt: "2026-09-10T11:30:00.000Z",
        }),
      ],
      new Date("2026-09-10T12:00:00.000Z"),
    );

    expect(metrics).toMatchObject({
      attendedLast30Days: 1,
      completionRate: 100,
      averageDurationMinutes: 120,
    });
  });

  it("mantém médias vazias quando ainda não há histórico", () => {
    expect(
      professionalMetrics([], new Date("2026-09-10T12:00:00.000Z")),
    ).toMatchObject({
      completionRate: null,
      averageRating: null,
      averageDurationMinutes: null,
    });
    expect(durationMetric(null)).toBe("—");
    expect(durationMetric(240)).toBe("4h");
    expect(durationMetric(90)).toBe("1h 30min");
  });
});
