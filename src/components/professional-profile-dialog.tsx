"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { Check, ImagePlus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  addProfessionalGalleryImage,
  deleteProfessionalGalleryImage,
  saveProfessionalAvatar,
  saveProfessionalProfile,
} from "@/modules/bookings/actions";
import type { Professional, Viewer } from "@/modules/marketplace/types";
import { Dialog } from "./dialog";

const fieldClass =
  "min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15";

export function ProfessionalProfileDialog({
  viewer,
  profile,
  onClose,
  onRefresh,
}: {
  viewer: Viewer;
  profile?: Professional;
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [message, setMessage] = useState("");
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

  async function uploadMedia(file: File, folder: "avatar" | "gallery") {
    const extension = fileExtension(file);
    if (
      !extension ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setMessage("Envie uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("Cada foto pode ter no máximo 5 MB.");
      return;
    }
    const client = createClient();
    if (!client) {
      setMessage("O envio de fotos está temporariamente indisponível.");
      return;
    }
    const path = `${viewer.id}/${folder}/${crypto.randomUUID()}.${extension}`;
    setMediaPending(true);
    setMessage("");
    try {
      const { error } = await client.storage
        .from("professional-media")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      const result =
        folder === "avatar"
          ? await saveProfessionalAvatar(path)
          : await addProfessionalGalleryImage(path);
      if (!result.ok) {
        await client.storage.from("professional-media").remove([path]);
        setMessage(result.message);
        return;
      }
      setMessage(result.message);
      onRefresh();
    } catch {
      setMessage("Não foi possível enviar esta foto. Tente novamente.");
    } finally {
      setMediaPending(false);
    }
  }

  function removeGalleryImage(id: string) {
    setMediaPending(true);
    setMessage("");
    void deleteProfessionalGalleryImage(id)
      .then((result) => {
        setMessage(result.message);
        if (result.ok) onRefresh();
      })
      .catch(() => setMessage("Não foi possível remover esta foto."))
      .finally(() => setMediaPending(false));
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
            defaultValue={profile?.name || viewer.name}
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
            <h3>Fotos do seu trabalho</h3>
            <p className="text-sm text-muted">
              Foto de perfil e até 6 imagens da galeria. JPG, PNG ou WebP de até
              5 MB.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-forest-3 bg-paper px-4 py-2 text-sm font-bold text-forest transition hover:bg-mint">
              <ImagePlus size={17} />
              {profile?.avatarUrl
                ? "Trocar foto de perfil"
                : "Adicionar foto de perfil"}
              <input
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={mediaPending}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void uploadMedia(file, "avatar");
                }}
              />
            </label>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-forest-3 bg-paper px-4 py-2 text-sm font-bold text-forest transition hover:bg-mint disabled:cursor-not-allowed disabled:opacity-60">
              <ImagePlus size={17} />
              Adicionar à galeria ({profile?.gallery?.length || 0}/6)
              <input
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={mediaPending || (profile?.gallery?.length || 0) >= 6}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void uploadMedia(file, "gallery");
                }}
              />
            </label>
          </div>
          {profile?.gallery?.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {profile.gallery.map((image) => (
                <div
                  className="relative aspect-[4/3] overflow-hidden rounded-lg bg-paper"
                  key={image.id}
                >
                  <Image
                    src={image.url}
                    alt="Foto do seu trabalho"
                    fill
                    sizes="180px"
                    className="object-cover"
                  />
                  <button
                    className="absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-paper/95 text-coral-dark shadow-soft"
                    type="button"
                    aria-label="Remover foto da galeria"
                    disabled={mediaPending}
                    onClick={() => removeGalleryImage(image.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </section>
        {message && (
          <p
            className="rounded-lg bg-cream p-3 text-sm text-forest"
            role="status"
          >
            {message}
          </p>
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
