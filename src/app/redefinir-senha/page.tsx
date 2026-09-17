"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { StatusMessage } from "@/components/status-message";
import { PageShell } from "@/components/page-shell";
import { PasswordInput } from "@/components/password-input";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <PageShell>
      <form
        className="ui-panel grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const password = String(form.get("password") || "");
          const confirmation = String(form.get("confirmation") || "");
          if (password !== confirmation) {
            setComplete(false);
            setMessage("As senhas precisam ser iguais.");
            return;
          }
          startTransition(async () => {
            const client = createClient();
            if (!client) {
              setComplete(false);
              setMessage(
                "A redefinição de senha está temporariamente indisponível.",
              );
              return;
            }
            const { error } = await client.auth.updateUser({ password });
            if (error) {
              setComplete(false);
              setMessage(
                "Não foi possível redefinir a senha. Peça um novo link e tente novamente.",
              );
              return;
            }
            setComplete(true);
            setMessage("Senha atualizada. Você já pode entrar no Chamaí.");
          });
        }}
      >
        <div>
          <h1 className="font-display text-2xl font-extrabold leading-snug text-forest sm:text-3xl">
            Crie uma nova senha
          </h1>
          <p className="mt-3 text-base leading-relaxed text-copy">
            Escolha uma senha com pelo menos oito caracteres.
          </p>
        </div>
        <label className="ui-label">
          Nova senha
          <PasswordInput
            className="ui-field"
            name="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        </label>
        <label className="ui-label">
          Confirme a nova senha
          <PasswordInput
            className="ui-field"
            name="confirmation"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        </label>
        {message && (
          <StatusMessage
            message={message}
            tone={complete ? "success" : "error"}
          />
        )}
        {complete ? (
          <button
            type="button"
            className="ui-button ui-button-primary"
            onClick={() => router.replace("/")}
          >
            Ir para o Chamaí <Check size={18} />
          </button>
        ) : (
          <button className="ui-button ui-button-primary" disabled={pending}>
            {pending ? "Salvando…" : "Salvar nova senha"}
            <ArrowRight size={18} />
          </button>
        )}
      </form>
    </PageShell>
  );
}
