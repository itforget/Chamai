export type ProfessionalImagePurpose = "avatar" | "gallery";

export type ProfessionalImageUploadResult = {
  ok: boolean;
  message: string;
};

export async function uploadProfessionalImage(
  file: File,
  purpose: ProfessionalImagePurpose,
  serviceId?: string,
): Promise<ProfessionalImageUploadResult> {
  const body = new FormData();
  body.set("file", file);
  body.set("purpose", purpose);
  if (serviceId) body.set("serviceId", serviceId);

  try {
    const response = await fetch("/api/profissional/imagens", {
      method: "POST",
      body,
    });
    const result =
      (await response.json()) as Partial<ProfessionalImageUploadResult>;
    if (typeof result.ok === "boolean" && typeof result.message === "string") {
      return { ok: result.ok, message: result.message };
    }
  } catch {
    // A mensagem padronizada abaixo evita expor detalhes da integração externa.
  }

  return {
    ok: false,
    message: "Não foi possível enviar esta foto. Tente novamente.",
  };
}
