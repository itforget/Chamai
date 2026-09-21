import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";

const activeStatuses = ["pending", "confirmed", "in_progress"];

export class AccountDeletionError extends Error {
  constructor(
    public readonly code:
      "active_bookings" | "billing_unavailable" | "migration_required",
  ) {
    super(code);
  }
}

async function assertNoActiveBookings(
  admin: SupabaseClient,
  userId: string,
  professionalId?: string,
) {
  const customerBookings = await admin
    .from("bookings")
    .select("id")
    .eq("customer_id", userId)
    .in("status", activeStatuses)
    .limit(1);
  if (customerBookings.error) throw customerBookings.error;
  if (customerBookings.data?.length)
    throw new AccountDeletionError("active_bookings");

  if (professionalId) {
    const professionalBookings = await admin
      .from("bookings")
      .select("id")
      .eq("professional_id", professionalId)
      .in("status", activeStatuses)
      .limit(1);
    if (professionalBookings.error) throw professionalBookings.error;
    if (professionalBookings.data?.length)
      throw new AccountDeletionError("active_bookings");
  }
}

async function removeProfessionalMedia(admin: SupabaseClient, userId: string) {
  const bucket = admin.storage.from("professional-media");
  const folders = [userId];
  const paths: string[] = [];

  while (folders.length) {
    const folder = folders.pop()!;
    let offset = 0;
    while (true) {
      const { data, error } = await bucket.list(folder, {
        limit: 100,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw error;
      for (const item of data || []) {
        const path = `${folder}/${item.name}`;
        if (item.id) paths.push(path);
        else folders.push(path);
      }
      if (!data || data.length < 100) break;
      offset += data.length;
    }
  }

  for (let start = 0; start < paths.length; start += 100) {
    const { error } = await bucket.remove(paths.slice(start, start + 100));
    if (error) throw error;
  }
}

export async function eraseUserAccount(
  admin: SupabaseClient,
  stripe: Stripe | null,
  userId: string,
) {
  const { data: ready, error: readinessError } = await admin.rpc(
    "account_deletion_ready",
  );
  if (readinessError || ready !== true)
    throw new AccountDeletionError("migration_required");

  const { data: professional, error } = await admin
    .from("professionals")
    .select("id,professional_subscriptions(stripe_customer_id)")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;

  const subscription = professional?.professional_subscriptions as
    { stripe_customer_id: string | null } | null | undefined;
  const customerId = subscription?.stripe_customer_id;
  if (customerId && !stripe)
    throw new AccountDeletionError("billing_unavailable");

  await assertNoActiveBookings(admin, userId, professional?.id);
  await removeProfessionalMedia(admin, userId);

  if (customerId && stripe) {
    try {
      // A Stripe cancela assinaturas ativas ao excluir o cliente.
      await stripe.customers.del(customerId);
    } catch (cause) {
      if (
        typeof cause !== "object" ||
        cause === null ||
        !("statusCode" in cause) ||
        cause.statusCode !== 404
      ) {
        throw cause;
      }
    }
  }

  const { error: deletionError } = await admin.auth.admin.deleteUser(userId);
  if (deletionError) throw deletionError;
}
