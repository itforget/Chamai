import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "Não autorizado." }, { status: 401 });

  const client = createAdminClient();
  if (!client)
    return Response.json({ error: "Serviço indisponível." }, { status: 503 });

  const { data, error } = await client.rpc("expire_pending_bookings");
  if (error)
    return Response.json(
      { error: "Não foi possível expirar reservas." },
      { status: 500 },
    );

  return Response.json({ expired: Number(data) || 0 });
}
