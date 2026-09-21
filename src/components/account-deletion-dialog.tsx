"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteOwnAccount } from "@/modules/accounts/actions";
import { Dialog } from "./dialog";
import { StatusMessage } from "./status-message";

export function AccountDeletionDialog({ onClose }: { onClose: () => void }) {
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <Dialog
      title="Excluir conta e dados"
      onClose={onClose}
      closeDisabled={pending}
    >
      <div className="grid gap-5 p-5 sm:p-6">
        <p className="text-copy">
          A exclusão é permanente. Seu perfil, endereços salvos, agendamentos,
          avaliações e fotos serão removidos. Se você assina o plano
          profissional, a assinatura será cancelada.
        </p>
        <p className="text-sm text-muted">
          Conclua ou cancele seus agendamentos em aberto antes de continuar.
          Registros que precisem ser mantidos por obrigação legal seguem os
          prazos informados na Política de Privacidade.
        </p>
        <label className="ui-label">
          Digite EXCLUIR para confirmar
          <input
            className="ui-field"
            autoComplete="off"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
        </label>
        {message && <StatusMessage message={message} tone="error" />}
        <button
          type="button"
          className="ui-button ui-button-danger"
          disabled={pending || confirmation !== "EXCLUIR"}
          onClick={() =>
            startTransition(async () => {
              try {
                const result = await deleteOwnAccount(confirmation);
                if (!result.ok) {
                  setMessage(result.message);
                  return;
                }
                window.location.replace("/");
              } catch {
                setMessage(
                  "Não foi possível excluir a conta. Tente novamente.",
                );
              }
            })
          }
        >
          <Trash2 size={17} aria-hidden="true" />
          {pending ? "Excluindo conta…" : "Excluir minha conta"}
        </button>
        <button
          type="button"
          className="ui-button ui-button-secondary"
          disabled={pending}
          onClick={onClose}
        >
          Manter minha conta
        </button>
      </div>
    </Dialog>
  );
}
