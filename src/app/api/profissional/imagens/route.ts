import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  detectSupportedImage,
  ImageModerationError,
  imageContainsExplicitContent,
  maximumProfessionalImageBytes,
} from "@/modules/media/image-moderation";

export const runtime = "nodejs";

const uploadInput = z.discriminatedUnion("purpose", [
  z.object({ purpose: z.literal("avatar") }),
  z.object({ purpose: z.literal("gallery"), serviceId: z.uuid() }),
]);

function json(message: string, status: number, ok = false) {
  return Response.json({ ok, message }, { status });
}

function requestOriginIsValid(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  const url = new URL(request.url);
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    .trim();
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    .trim();
  const host = forwardedHost || request.headers.get("host") || url.host;
  const protocol = forwardedProtocol || url.protocol.replace(":", "");
  return origin === `${protocol}://${host}`;
}

export async function POST(request: Request) {
  if (!requestOriginIsValid(request)) return json("Solicitação inválida.", 403);

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > maximumProfessionalImageBytes + 256 * 1024)
    return json("Cada foto pode ter no máximo 5 MB.", 413);

  const client = await createClient();
  if (!client)
    return json("O envio de fotos está temporariamente indisponível.", 503);

  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return json("Entre na sua conta para continuar.", 401);
  const admin = createAdminClient();
  if (!admin)
    return json("O envio de fotos está temporariamente indisponível.", 503);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json("Não foi possível ler a imagem enviada.", 400);
  }

  const parsed = uploadInput.safeParse({
    purpose: form.get("purpose"),
    serviceId: form.get("serviceId") || undefined,
  });
  if (!parsed.success) return json("Destino da foto inválido.", 400);

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    return json("Selecione uma imagem para enviar.", 400);
  if (file.size > maximumProfessionalImageBytes)
    return json("Cada foto pode ter no máximo 5 MB.", 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = detectSupportedImage(bytes);
  if (!image) return json("Envie uma imagem JPG, PNG ou WebP válida.", 415);

  if (parsed.data.purpose === "avatar") {
    const { data, error } = await client
      .from("professionals")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) return json("Não foi possível validar seu perfil.", 500);
    if (!data) return json("Crie seu perfil profissional primeiro.", 403);
  } else {
    const { data, error } = await client
      .from("professional_services")
      .select("id,professionals!inner(user_id)")
      .eq("id", parsed.data.serviceId)
      .eq("professionals.user_id", user.id)
      .maybeSingle();
    if (error) return json("Não foi possível validar o serviço.", 500);
    if (!data) return json("Esse serviço não pertence ao seu perfil.", 403);
  }

  try {
    if (await imageContainsExplicitContent(bytes, image.mimeType)) {
      return json(
        "Esta foto foi recusada porque pode conter conteúdo adulto ou sexualmente sugestivo.",
        422,
      );
    }
  } catch (error) {
    if (error instanceof ImageModerationError && error.code === "invalid_image")
      return json(
        "Não foi possível analisar esta imagem. Escolha outra foto.",
        422,
      );
    console.error("professional_image_moderation_failed");
    return json(
      "A verificação de segurança está temporariamente indisponível. Tente novamente.",
      503,
    );
  }

  const folder = parsed.data.purpose === "avatar" ? "avatar" : "gallery";
  const path = `${user.id}/${folder}/${crypto.randomUUID()}.${image.extension}`;
  const { error: uploadError } = await admin.storage
    .from("professional-media")
    .upload(path, bytes, { contentType: image.mimeType, upsert: false });
  if (uploadError) return json("Não foi possível armazenar esta foto.", 500);

  if (parsed.data.purpose === "avatar") {
    const { data: oldPath, error } = await admin.rpc(
      "save_moderated_professional_avatar",
      { p_user_id: user.id, p_storage_path: path },
    );
    if (error) {
      await admin.storage.from("professional-media").remove([path]);
      return json("Não foi possível atualizar a foto de perfil.", 500);
    }
    if (typeof oldPath === "string" && oldPath !== path) {
      const { error: removalError } = await admin.storage
        .from("professional-media")
        .remove([oldPath]);
      if (removalError) console.error("old_professional_avatar_removal_failed");
    }
    return json("Foto de perfil atualizada.", 200, true);
  }

  const { error } = await admin.rpc(
    "add_moderated_professional_service_gallery_image",
    {
      p_user_id: user.id,
      p_service_id: parsed.data.serviceId,
      p_storage_path: path,
    },
  );
  if (error) {
    await admin.storage.from("professional-media").remove([path]);
    const message = error.message.includes("GALLERY_LIMIT_REACHED")
      ? "Sua galeria já tem o limite de 6 fotos."
      : "Não foi possível adicionar a foto ao serviço.";
    return json(message, 409);
  }

  return json("Foto adicionada ao serviço.", 200, true);
}
