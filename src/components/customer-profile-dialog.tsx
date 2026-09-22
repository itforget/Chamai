"use client";

import { useState, useTransition } from "react";
import { Check, Trash2 } from "lucide-react";
import { saveCustomerProfile } from "@/modules/accounts/actions";
import type { Viewer } from "@/modules/marketplace/types";
import { BirthDateInput } from "./birth-date-input";
import { Dialog } from "./dialog";
import { StatusMessage } from "./status-message";

export function CustomerProfileDialog({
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
  const nameParts = viewer.name.trim().split(/\s+/);

  return (
    <Dialog title="Editar perfil" onClose={onClose}>
      <form
        className="grid gap-5 p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          startTransition(async () => {
            const result = await saveCustomerProfile({
              firstName: form.get("firstName"),
              lastName: form.get("lastName"),
              birthDate: form.get("birthDate"),
              phone: form.get("phone"),
            });
            setMessage(result.message);
            setMessageIsSuccess(result.ok);
            if (result.ok) onRefresh();
          });
        }}
      >
        <p className="text-base leading-relaxed text-copy">
          Mantenha seus dados atualizados para que o profissional consiga falar
          com você sobre o atendimento.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="ui-label">
            Nome
            <input
              className="ui-field"
              name="firstName"
              required
              minLength={2}
              maxLength={50}
              autoComplete="given-name"
              defaultValue={viewer.firstName || nameParts[0] || ""}
            />
          </label>
          <label className="ui-label">
            Sobrenome
            <input
              className="ui-field"
              name="lastName"
              required
              minLength={2}
              maxLength={80}
              autoComplete="family-name"
              defaultValue={viewer.lastName || nameParts.slice(1).join(" ")}
            />
          </label>
          <label className="ui-label">
            WhatsApp com DDD
            <input
              className="ui-field"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              minLength={10}
              maxLength={15}
              defaultValue={viewer.phone || ""}
              placeholder="(61) 99999-9999"
            />
          </label>
          <label className="ui-label">
            Data de nascimento
            <BirthDateInput
              className="ui-field"
              defaultValue={viewer.birthDate || ""}
            />
          </label>
        </div>
        <label className="ui-label">
          E-mail da conta
          <input
            className="ui-field bg-cream text-muted"
            value={viewer.email}
            readOnly
          />
        </label>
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
          disabled={pending}
          onClick={onDeleteRequest}
        >
          <Trash2 size={17} aria-hidden="true" /> Excluir conta
        </button>
      </section>
    </Dialog>
  );
}
