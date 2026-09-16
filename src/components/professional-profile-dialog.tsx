"use client";

import { useState, useTransition } from "react";
import { Check, ImagePlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  saveProfessionalAvatar,
  saveProfessionalProfile,
} from "@/modules/bookings/actions";
import type { Viewer } from "@/modules/marketplace/types";
import { Dialog } from "./dialog";
import { StatusMessage } from "./status-message";

const fieldClass =
  "min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15";

export function ProfessionalProfileDialog({
  viewer,
  onClose,
  onRefresh,
}: {
  viewer: Viewer;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [message, setMessage] = useState("");
  const [messageIsSuccess, setMessageIsSuccess] = useState(false);
  const [pending, startTransition] = useTransition();
  const [mediaPending, setMediaPending] = useState(false);
  const maxBirthDate = new Date();
  maxBirthDate.setFullYear(maxBirthDate.getFullYear() - 18);

  function fileExtension(file: File) {
    const extension = file.name.split(".").pop()?.toLowerCase();
    return extension && ["jpg", "jpeg", "png", "webp"].includes(extension)
      ? extension
      : null;
  }

  async function uploadAvatar(file: File) {
    const extension = fileExtension(file);
    if (
      !extension ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setMessage("Envie uma imagem JPG, PNG ou WebP.");
      setMessageIsSuccess(false);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("Cada foto pode ter no máximo 5 MB.");
      setMessageIsSuccess(false);
      return;
    }
    const client = createClient();
    if (!client) {
      setMessage("O envio de fotos está temporariamente indisponível.");
      setMessageIsSuccess(false);
      return;
    }
    const path = `${viewer.id}/avatar/${crypto.randomUUID()}.${extension}`;
    setMediaPending(true);
    setMessage("");
    setMessageIsSuccess(false);
    try {
      const { error } = await client.storage
        .from("professional-media")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      const result = await saveProfessionalAvatar(path);
      if (!result.ok) {
        await client.storage.from("professional-media").remove([path]);
        setMessage(result.message);
        setMessageIsSuccess(false);
        return;
      }
      setMessage(result.message);
      setMessageIsSuccess(true);
      onRefresh();
    } catch {
      setMessage("Não foi possível enviar esta foto. Tente novamente.");
      setMessageIsSuccess(false);
    } finally {
      setMediaPending(false);
    }
  }

  return (
    <Dialog title="Editar perfil profissional" onClose={onClose} wide>
      <form
        className="grid gap-5 p-5 md:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          startTransition(async () => {
            const result = await saveProfessionalProfile({
              firstName: form.get("firstName"),
              lastName: form.get("lastName"),
              birthDate: form.get("birthDate"),
              phone: form.get("phone"),
              name: form.get("name"),
            });
            setMessage(result.message);
            setMessageIsSuccess(result.ok);
            if (result.ok) onRefresh();
          });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Nome
            <input
              className={fieldClass}
              name="firstName"
              required
              minLength={2}
              maxLength={50}
              autoComplete="given-name"
              defaultValue={viewer.firstName || ""}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Sobrenome
            <input
              className={fieldClass}
              name="lastName"
              required
              minLength={2}
              maxLength={80}
              autoComplete="family-name"
              defaultValue={viewer.lastName || ""}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Celular
            <input
              className={fieldClass}
              name="phone"
              type="tel"
              required
              autoComplete="tel"
              defaultValue={viewer.phone || ""}
              placeholder="(61) 99999-9999"
            />
          </label>
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Data de nascimento
            <input
              className={fieldClass}
              name="birthDate"
              type="date"
              required
              min="1926-01-01"
              max={maxBirthDate.toISOString().slice(0, 10)}
              defaultValue={viewer.birthDate || ""}
            />
          </label>
        </div>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Nome exibido aos clientes
          <input
            className={fieldClass}
            name="name"
            required
            minLength={3}
            maxLength={80}
            defaultValue={viewer.name}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          E-mail da conta
          <input
            className={`${fieldClass} bg-cream text-muted`}
            value={viewer.email}
            readOnly
          />
        </label>
        <section className="grid gap-3 rounded-xl bg-cream p-4">
          <div>
            <h3>Foto de perfil</h3>
            <p className="text-sm text-muted">
              JPG, PNG ou WebP de até 5 MB. As fotos dos serviços são
              adicionadas ao criar ou editar cada serviço.
            </p>
          </div>
          <label className="inline-flex w-fit min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-forest-3 bg-paper px-4 py-2 text-sm font-bold text-forest transition hover:bg-mint">
            <ImagePlus size={17} />
            {mediaPending ? "Enviando…" : "Adicionar ou trocar foto"}
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={mediaPending}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.currentTarget.value = "";
                if (file) void uploadAvatar(file);
              }}
            />
          </label>
        </section>
        {message && (
          <StatusMessage
            message={message}
            tone={messageIsSuccess ? "success" : "error"}
          />
        )}
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-coral px-5 py-2.5 font-bold text-white transition hover:bg-coral-dark disabled:cursor-not-allowed disabled:opacity-60"
          disabled={pending}
        >
          <Check size={17} /> {pending ? "Salvando…" : "Salvar perfil"}
        </button>
      </form>
    </Dialog>
  );
}
