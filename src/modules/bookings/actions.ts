"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  bookingInput,
  customerAddressInput,
  professionalProfileInput,
  professionalServiceInput,
  scheduleWindowsInput,
} from "./validation";
import { z } from "zod";
import { sendBookingConfirmationEmail } from "@/lib/email/resend";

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
  if (message.includes("CUSTOMER_EMAIL_REQUIRED"))
    return "Sua conta precisa ter um e-mail válido para receber a confirmação.";
  if (message.includes("OWN_BOOKING"))
    return "Você não pode contratar o próprio serviço.";
  if (message.includes("PROFESSIONAL_ACCOUNT_REQUIRED"))
    return "Crie seu perfil profissional antes de gerenciar serviços.";
  if (message.includes("SERVICE_NOT_AVAILABLE"))
    return "Esse serviço está pausado ou não está mais disponível.";
  if (message.includes("PROFESSIONAL_PLAN_INACTIVE"))
    return "Esse profissional não está disponível para novos agendamentos no momento.";
  if (message.includes("SERVICE_NOT_FOUND"))
    return "Esse serviço não foi encontrado no seu perfil.";
  if (message.includes("GALLERY_LIMIT_REACHED"))
    return "Sua galeria já tem o limite de 6 fotos.";
  if (message.includes("INVALID_MEDIA_PATH"))
    return "Não foi possível validar o arquivo enviado.";
  if (message.includes("INVALID_PROFESSIONAL_DATA"))
    return "Confira nome, celular, data de nascimento e nome profissional.";
  if (message.includes("INVALID_TRANSITION"))
    return "Essa alteração não está disponível para o estado ou horário do atendimento.";
  if (message.includes("SCHEDULE_CONFLICT"))
    return "Há agendamentos futuros nesse dia. Cancele-os antes de retirar o dia da agenda.";
  if (message.includes("RESCHEDULE_NOT_AVAILABLE"))
    return "Este agendamento não pode mais ser reagendado.";
  if (message.includes("INVALID_ADDRESS"))
    return "Confira os dados do endereço salvo.";
  return "Não foi possível concluir. Atualize a página e tente novamente.";
}

async function call(
  name: string,
  args: Record<string, unknown>,
): Promise<Result> {
  const client = await createClient();
  if (!client)
    return {
      ok: false,
      message:
        "Este recurso está temporariamente indisponível. Tente novamente.",
    };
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
  const client = await createClient();
  if (!client)
    return {
      ok: false,
      message:
        "Este recurso está temporariamente indisponível. Tente novamente.",
    };
  const { error: expireError } = await client.rpc("expire_pending_bookings");
  if (expireError)
    return { ok: false, message: readableError(expireError.message) };
  return call("create_booking", {
    p_service_id: b.serviceId,
    p_starts_at: b.start,
    p_neighborhood: b.neighborhood,
    p_customer_name: b.customerName,
    p_address: b.address,
    p_notes: b.notes,
    p_request_id: b.requestId,
    p_location_latitude: b.latitude,
    p_location_longitude: b.longitude,
  });
}

export async function rescheduleBooking(
  bookingId: string,
  input: unknown,
): Promise<Result> {
  if (!z.uuid().safeParse(bookingId).success)
    return { ok: false, message: "Agendamento inválido." };
  const parsed = bookingInput.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0].message };
  const b = parsed.data;
  return call("reschedule_booking", {
    p_booking_id: bookingId,
    p_starts_at: b.start,
    p_customer_name: b.customerName,
    p_neighborhood: b.neighborhood,
    p_address: b.address,
    p_notes: b.notes,
    p_request_id: b.requestId,
    p_location_latitude: b.latitude,
    p_location_longitude: b.longitude,
  });
}

export async function saveCustomerAddress(input: unknown): Promise<Result> {
  const parsed = customerAddressInput.safeParse(input);
  if (!parsed.success)
    return { ok: false, message: "Confira os dados do endereço salvo." };
  const address = parsed.data;
  return call("save_customer_address", {
    p_label: address.label,
    p_address: address.address,
    p_neighborhood: address.neighborhood,
    p_latitude: address.latitude,
    p_longitude: address.longitude,
    p_notes: address.notes,
  });
}

export async function toggleCustomerFavorite(
  serviceId: string,
): Promise<Result> {
  if (!z.uuid().safeParse(serviceId).success)
    return { ok: false, message: "Serviço inválido." };
  return call("toggle_customer_favorite", { p_service_id: serviceId });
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

export async function confirmBooking(id: string): Promise<Result> {
  if (!z.uuid().safeParse(id).success)
    return { ok: false, message: "Agendamento inválido." };
  const client = await createClient();
  if (!client)
    return {
      ok: false,
      message: "Este recurso está temporariamente indisponível.",
    };
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user)
    return { ok: false, message: "Entre na sua conta para continuar." };

  const { error } = await client.rpc("change_booking_status", {
    p_booking_id: id,
    p_status: "confirmed",
  });
  if (error) return { ok: false, message: readableError(error.message) };

  const { data: booking, error: bookingError } = await client
    .from("bookings")
    .select(
      "id,customer_name,customer_email,professional_name,service_title,starts_at,neighborhood,address",
    )
    .eq("id", id)
    .single();
  if (bookingError || !booking) {
    revalidatePath("/");
    return { ok: true, message: "Agendamento confirmado." };
  }

  const email = await sendBookingConfirmationEmail({
    id: booking.id,
    customerName: booking.customer_name,
    customerEmail: booking.customer_email,
    professionalName: booking.professional_name,
    serviceTitle: booking.service_title,
    startsAt: booking.starts_at,
    neighborhood: booking.neighborhood,
    address: booking.address,
  });
  revalidatePath("/");
  return {
    ok: true,
    message: email.sent
      ? "Agendamento confirmado e cliente avisado por e-mail."
      : email.configured
        ? "Agendamento confirmado, mas não foi possível enviar o e-mail ao cliente."
        : "Agendamento confirmado. Configure o Resend para avisar o cliente por e-mail.",
  };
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
      message: "Confira os dados do perfil profissional.",
    };
  const p = parsed.data;
  return call("save_professional_profile", {
    p_first_name: p.firstName,
    p_last_name: p.lastName,
    p_birth_date: p.birthDate,
    p_phone: p.phone,
    p_name: p.name,
  });
}

const professionalMediaPath = z
  .string()
  .regex(
    /^[0-9a-f-]{36}\/(avatar|gallery)\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/,
  );

export async function saveProfessionalAvatar(path: string): Promise<Result> {
  if (!professionalMediaPath.safeParse(path).success)
    return { ok: false, message: "Arquivo de perfil inválido." };
  const client = await createClient();
  if (!client)
    return { ok: false, message: "O envio de foto está indisponível." };
  const { data, error } = await client.rpc("save_professional_avatar", {
    p_storage_path: path,
  });
  if (error) return { ok: false, message: readableError(error.message) };
  if (typeof data === "string" && data !== path) {
    await client.storage.from("professional-media").remove([data]);
  }
  revalidatePath("/");
  return { ok: true, message: "Foto de perfil atualizada." };
}

export async function addProfessionalServiceGalleryImage(
  serviceId: string,
  path: string,
): Promise<Result> {
  if (!z.uuid().safeParse(serviceId).success)
    return { ok: false, message: "Serviço inválido." };
  if (!professionalMediaPath.safeParse(path).success)
    return { ok: false, message: "Arquivo de galeria inválido." };
  return call("add_professional_service_gallery_image", {
    p_service_id: serviceId,
    p_storage_path: path,
  });
}

export async function deleteProfessionalServiceGalleryImage(
  id: string,
): Promise<Result> {
  if (!z.uuid().safeParse(id).success)
    return { ok: false, message: "Foto de galeria inválida." };
  const client = await createClient();
  if (!client)
    return { ok: false, message: "A remoção de foto está indisponível." };
  const { data, error } = await client.rpc(
    "delete_professional_service_gallery_image",
    { p_image_id: id },
  );
  if (error) return { ok: false, message: readableError(error.message) };
  if (typeof data === "string") {
    const { error: storageError } = await client.storage
      .from("professional-media")
      .remove([data]);
    if (storageError) {
      revalidatePath("/");
      return {
        ok: false,
        message:
          "A foto saiu da galeria, mas não foi possível apagar o arquivo.",
      };
    }
  }
  revalidatePath("/");
  return { ok: true, message: "Foto removida do serviço." };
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
    p_neighborhoods: service.neighborhoods,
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

export async function setSchedule(windows: unknown): Promise<Result> {
  const parsed = scheduleWindowsInput.safeParse(windows);
  if (!parsed.success) return { ok: false, message: "Agenda inválida." };
  return call("set_schedule", {
    p_windows: parsed.data.map((window) => ({
      weekday: window.weekday,
      start_minute: window.start,
      end_minute: window.end,
    })),
  });
}

export async function setDayBlock(
  day: string,
  blocked: boolean,
): Promise<Result> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
    return { ok: false, message: "Data inválida." };
  return call("set_day_block", { p_day: day, p_blocked: blocked });
}
