"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  bookingInput,
  professionalProfileInput,
  professionalServiceInput,
} from "./validation";
import { z } from "zod";

type Result = { ok: boolean; message: string; id?: string };

function readableError(message: string): string {
  if (
    message.includes("SLOT_UNAVAILABLE") ||
    message.includes("busy_intervals_no_overlap")
  )
    return "Esse horário acabou de ficar indisponível. Escolha outro horário.";
  if (message.includes("OUTSIDE_SCHEDULE"))
    return "O horário está fora da agenda ou da antecedência mínima de 2 horas.";
  if (message.includes("AREA_NOT_SERVED"))
    return "O profissional não atende essa região.";
  if (message.includes("OWN_BOOKING"))
    return "Você não pode contratar o próprio serviço.";
  if (message.includes("CUSTOMER_ACCOUNT_REQUIRED"))
    return "Agendamentos são feitos somente por uma conta de cliente.";
  if (message.includes("PROFESSIONAL_ACCOUNT_REQUIRED"))
    return "Use uma conta profissional para gerenciar serviços.";
  if (message.includes("SERVICE_NOT_AVAILABLE"))
    return "Esse serviço está pausado ou não está mais disponível.";
  if (message.includes("SERVICE_NOT_FOUND"))
    return "Esse serviço não foi encontrado no seu perfil.";
  if (message.includes("INVALID_TRANSITION"))
    return "Essa alteração não está disponível para o estado ou horário do atendimento.";
  if (message.includes("SCHEDULE_CONFLICT"))
    return "Há agendamentos futuros nesse dia. Cancele-os antes de retirar o dia da agenda.";
  return "Não foi possível concluir. Atualize a página e tente novamente.";
}

async function call(
  name: string,
  args: Record<string, unknown>,
): Promise<Result> {
  const client = await createClient();
  if (!client) return { ok: false, message: "Supabase não configurado." };
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user)
    return { ok: false, message: "Entre na sua conta para continuar." };
  const { data, error } = await client.rpc(name, args);
  if (error) return { ok: false, message: readableError(error.message) };
  revalidatePath("/");
  return {
    ok: true,
    message: "Tudo certo!",
    id: typeof data === "string" ? data : undefined,
  };
}

export async function createBooking(input: unknown): Promise<Result> {
  const parsed = bookingInput.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0].message };
  const b = parsed.data;
  return call("create_booking", {
    p_service_id: b.serviceId,
    p_starts_at: b.start,
    p_neighborhood: b.neighborhood,
    p_address: b.address,
    p_notes: b.notes,
    p_request_id: b.requestId,
  });
}

export async function changeBookingStatus(
  id: string,
  status: string,
): Promise<Result> {
  if (
    !z.uuid().safeParse(id).success ||
    !["cancelled", "in_progress", "completed"].includes(status)
  )
    return { ok: false, message: "Alteração inválida." };
  return call("change_booking_status", { p_booking_id: id, p_status: status });
}

export async function reviewBooking(
  id: string,
  rating: number,
  review: string,
): Promise<Result> {
  if (
    !z
      .object({
        id: z.uuid(),
        rating: z.number().int().min(1).max(5),
        review: z.string().trim().max(1000),
      })
      .safeParse({ id, rating, review }).success
  )
    return { ok: false, message: "Revise sua avaliação." };
  return call("review_booking", {
    p_booking_id: id,
    p_rating: rating,
    p_review: review.trim(),
  });
}

export async function saveProfessionalProfile(input: unknown): Promise<Result> {
  const parsed = professionalProfileInput.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: "Confira o nome profissional e as regiões atendidas.",
    };
  const p = parsed.data;
  return call("save_professional_profile", {
    p_name: p.name,
    p_neighborhoods: p.neighborhoods,
  });
}

export async function saveProfessionalService(input: unknown): Promise<Result> {
  const parsed = professionalServiceInput.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: "Confira os dados do serviço." };
  const service = parsed.data;
  return call("save_professional_service", {
    p_service_id: service.id,
    p_service_type: service.serviceType,
    p_title: service.title,
    p_description: service.bio,
    p_price: service.price,
    p_duration: service.duration,
  });
}

export async function setProfessionalServiceStatus(
  id: string,
  status: "active" | "paused",
): Promise<Result> {
  if (!z.uuid().safeParse(id).success)
    return { ok: false, message: "Serviço inválido." };
  return call("set_professional_service_status", {
    p_service_id: id,
    p_status: status,
  });
}

export async function deleteProfessionalService(id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success)
    return { ok: false, message: "Serviço inválido." };
  return call("delete_professional_service", { p_service_id: id });
}

export async function setSchedule(weekdays: number[]): Promise<Result> {
  if (
    !z.array(z.number().int().min(0).max(6)).max(7).safeParse(weekdays).success
  )
    return { ok: false, message: "Agenda inválida." };
  return call("set_schedule", { p_weekdays: [...new Set(weekdays)] });
}

export async function setDayBlock(
  day: string,
  blocked: boolean,
): Promise<Result> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
    return { ok: false, message: "Data inválida." };
  return call("set_day_block", { p_day: day, p_blocked: blocked });
}
