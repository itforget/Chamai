import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";

vi.mock("server-only", () => ({}));
import {
  AccountDeletionError,
  eraseUserAccount,
} from "@/modules/accounts/deletion";

const userId = "11111111-1111-4111-8111-111111111111";

function fixture(options?: {
  activeBooking?: boolean;
  customerId?: string | null;
  professional?: boolean;
  migrationReady?: boolean;
  storageError?: boolean;
}) {
  const events: string[] = [];
  const customerId = options?.customerId ?? null;
  const storageFiles: Record<string, { name: string; id: string | null }[]> = {
    [userId]: [
      { name: "avatar", id: null },
      { name: "gallery", id: null },
    ],
    [userId + "/avatar"]: [{ name: "a.jpg", id: "file-1" }],
    [userId + "/gallery"]: [{ name: "b.webp", id: "file-2" }],
  };
  const remove = vi.fn(async (paths: string[]) => {
    events.push("storage:" + paths.join(","));
    return {
      data: paths,
      error: options?.storageError ? new Error("storage failed") : null,
    };
  });
  const deleteUser = vi.fn(async () => {
    events.push("auth");
    return { data: {}, error: null };
  });
  const admin = {
    rpc: vi.fn(async () => ({
      data: options?.migrationReady === false ? false : true,
      error: null,
    })),
    from: (table: string) => {
      if (table === "professionals")
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data:
                  options?.professional === false
                    ? null
                    : {
                        id: "pro-1",
                        professional_subscriptions: {
                          stripe_customer_id: customerId,
                        },
                      },
                error: null,
              }),
            }),
          }),
        };
      if (table === "bookings")
        return {
          select: () => ({
            eq: () => ({
              in: () => ({
                limit: async () => ({
                  data: options?.activeBooking ? [{ id: "booking-1" }] : [],
                  error: null,
                }),
              }),
            }),
          }),
        };
      throw new Error("Unexpected table: " + table);
    },
    storage: {
      from: () => ({
        list: async (folder: string) => ({
          data: storageFiles[folder] || [],
          error: null,
        }),
        remove,
      }),
    },
    auth: { admin: { deleteUser } },
  } as unknown as SupabaseClient;
  const del = vi.fn(async () => {
    events.push("stripe");
    return { id: customerId, deleted: true };
  });
  const stripe = { customers: { del } } as unknown as Stripe;
  return { admin, stripe, events, remove, del, deleteUser };
}

describe("exclusão de dados da conta", () => {
  it("bloqueia exclusão com agendamento em aberto", async () => {
    const { admin, stripe, remove, del, deleteUser } = fixture({
      activeBooking: true,
      customerId: "cus_1",
    });
    await expect(eraseUserAccount(admin, stripe, userId)).rejects.toEqual(
      new AccountDeletionError("active_bookings"),
    );
    expect(remove).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("apaga fotos, cancela a assinatura e exclui o usuário nesta ordem", async () => {
    const { admin, stripe, events, remove, del, deleteUser } = fixture({
      customerId: "cus_1",
    });
    await eraseUserAccount(admin, stripe, userId);
    expect(remove).toHaveBeenCalledWith([
      userId + "/gallery/b.webp",
      userId + "/avatar/a.jpg",
    ]);
    expect(del).toHaveBeenCalledWith("cus_1");
    expect(deleteUser).toHaveBeenCalledWith(userId);
    expect(events).toEqual([
      "storage:" + userId + "/gallery/b.webp," + userId + "/avatar/a.jpg",
      "stripe",
      "auth",
    ]);
  });

  it("não apaga a conta se a assinatura não pode ser cancelada", async () => {
    const { admin, remove, deleteUser } = fixture({ customerId: "cus_1" });
    await expect(eraseUserAccount(admin, null, userId)).rejects.toEqual(
      new AccountDeletionError("billing_unavailable"),
    );
    expect(remove).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("exclui uma conta que só usa o perfil de cliente", async () => {
    const { admin, events, deleteUser, del } = fixture({
      professional: false,
    });
    await eraseUserAccount(admin, null, userId);
    expect(deleteUser).toHaveBeenCalledWith(userId);
    expect(del).not.toHaveBeenCalled();
    expect(events.at(-1)).toBe("auth");
  });

  it("não inicia a exclusão antes da migração do banco", async () => {
    const { admin, stripe, remove, del, deleteUser } = fixture({
      migrationReady: false,
      customerId: "cus_1",
    });
    await expect(eraseUserAccount(admin, stripe, userId)).rejects.toEqual(
      new AccountDeletionError("migration_required"),
    );
    expect(remove).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it("não apaga a conta se falhar a remoção das fotos", async () => {
    const { admin, stripe, del, deleteUser } = fixture({
      storageError: true,
      customerId: "cus_1",
    });
    await expect(eraseUserAccount(admin, stripe, userId)).rejects.toThrow(
      "storage failed",
    );
    expect(del).not.toHaveBeenCalled();
    expect(deleteUser).not.toHaveBeenCalled();
  });
});
