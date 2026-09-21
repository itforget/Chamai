"use client";

import { useState, useTransition } from "react";
import { Check, ImagePlus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  saveProfessionalAvatar,
  saveProfessionalProfile,
} from "@/modules/bookings/actions";
import type { Viewer } from "@/modules/marketplace/types";
import { Dialog } from "./dialog";
import { StatusMessage } from "./status-message";
import { BirthDateInput } from "./birth-date-input";

const fieldClass = "ui-field";

export function ProfessionalProfileDialog({
  viewer,
  onClose,
  onRefresh,
  onDeleteRequest,
}: {
  viewer: Viewer;
  onClose: () => void;
  onRefresh: () => void;
  onDeleteRequest: () => void;
}) {
  const [message, setMessage] = useState("");
  const [messageIsSuccess, setMessageIsSuccess] = useState(false);
  const [pending, startTransition] = useTransition();
  const [mediaPending, setMediaPending] = useState(false);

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
        className="grid gap-5 p-5 sm:p-6"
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
        <p className="text-base leading-relaxed text-copy">
          Mantenha seus dados atualizados. Seu nome profissional e sua foto
          ajudam os clientes a reconhecer você.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="ui-label">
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
          <label className="ui-label">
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
          <label className="ui-label">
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
          <label className="ui-label">
            Data de nascimento
            <BirthDateInput
              className={fieldClass}
              defaultValue={viewer.birthDate || ""}
            />
          </label>
        </div>
        <label className="ui-label">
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
        <label className="ui-label">
          E-mail da conta
          <input
            className={`${fieldClass} bg-cream text-muted`}
            value={viewer.email}
            readOnly
          />
        </label>
        <section className="ui-form-section">
          <div>
            <h3 className="font-display text-lg font-extrabold text-forest">
              Foto de perfil
            </h3>
            <p className="text-sm text-muted">
              JPG, PNG ou WebP de até 5 MB. As fotos dos serviços são
              adicionadas ao criar ou editar cada serviço.
            </p>
          </div>
          <label className="ui-button ui-button-secondary w-fit cursor-pointer focus-within:ring-2 focus-within:ring-forest-3">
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
        <button className="ui-button ui-button-primary" disabled={pending}>
          <Check size={17} /> {pending ? "Salvando…" : "Salvar perfil"}
        </button>
      </form>
      <section className="mx-5 mb-5 grid gap-3 border-t border-line pt-5 sm:mx-6 sm:mb-6">
        <h3 className="font-display text-lg font-extrabold text-forest">
          Exclusão da conta
        </h3>
        <p className="text-sm text-muted">
          Você pode excluir sua conta e os dados associados a ela.
        </p>
        <button
          type="button"
          className="ui-button ui-button-danger w-fit"
          disabled={pending || mediaPending}
          onClick={onDeleteRequest}
        >
          <Trash2 size={17} aria-hidden="true" /> Excluir conta
        </button>
      </section>
    </Dialog>
  );
}
