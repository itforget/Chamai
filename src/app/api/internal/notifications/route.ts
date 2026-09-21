import { timingSafeEqual } from "node:crypto";
import { dispatchBookingNotifications } from "@/modules/notifications/worker";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const secret = process.env.NOTIFICATIONS_CRON_SECRET;
  const expected = Buffer.from("Bearer " + (secret || ""));
  const supplied = Buffer.from(request.headers.get("authorization") || "");
  if (
    !secret ||
    secret.length < 32 ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  ) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const result = await dispatchBookingNotifications(10);
    return Response.json(result, { status: result.failed ? 503 : 200 });
  } catch {
    console.error("booking_notification_worker_failed");
    return Response.json(
      { error: "Não foi possível processar os avisos." },
      { status: 503 },
    );
  }
}
