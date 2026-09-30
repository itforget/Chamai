import { describe, expect, it } from "vitest";
import {
  bookingIsUpcoming,
  sortBookingsByStart,
} from "@/modules/bookings/presentation";
import type { Booking } from "@/modules/marketplace/types";

function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    professionalId: "00000000-0000-0000-0000-000000000002",
    customerId: "00000000-0000-0000-0000-000000000003",
    customerName: "Cliente",
    professionalName: "Profissional",
    serviceTitle: "Serviço",
    start: "2026-10-01T12:00:00-03:00",
    end: "2026-10-01T13:00:00-03:00",
    price: 10000,
    neighborhood: "Plano Piloto",
    address: "SQN 100, Brasília",
    notes: "",
    status: "confirmed",
    createdAt: "2026-09-30T10:00:00-03:00",
    updatedAt: "2026-09-30T10:00:00-03:00",
    ...overrides,
  };
}

describe("customer booking presentation", () => {
  it("keeps confirmed bookings in upcoming only until their start", () => {
    expect(
      bookingIsUpcoming(
        booking({ start: "2026-10-01T12:00:00-03:00" }),
        Date.parse("2026-10-01T11:59:00-03:00"),
      ),
    ).toBe(true);
    expect(
      bookingIsUpcoming(
        booking({ start: "2026-10-01T12:00:00-03:00" }),
        Date.parse("2026-10-01T12:01:00-03:00"),
      ),
    ).toBe(false);
  });

  it("keeps an appointment in progress visible even after its start", () => {
    expect(
      bookingIsUpcoming(
        booking({ status: "in_progress" }),
        Date.parse("2026-10-01T13:00:00-03:00"),
      ),
    ).toBe(true);
  });

  it("sorts bookings chronologically without mutating the input", () => {
    const later = booking({
      id: "00000000-0000-0000-0000-000000000004",
      start: "2026-10-02T12:00:00-03:00",
    });
    const earlier = booking({
      id: "00000000-0000-0000-0000-000000000005",
      start: "2026-10-01T12:00:00-03:00",
    });
    const input = [later, earlier];
    expect(sortBookingsByStart(input).map((item) => item.id)).toEqual([
      earlier.id,
      later.id,
    ]);
    expect(input[0].id).toBe(later.id);
  });
});
