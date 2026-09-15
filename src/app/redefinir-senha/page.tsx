"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [complete, setComplete] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <main className="grid min-h-screen place-items-center bg-cream px-5 py-10">
      <form
        className="grid w-full max-w-md gap-4.5 rounded-2xl border border-line bg-paper p-6 shadow-card"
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
        <span className="flex items-center gap-2 text-[.69rem] font-extrabold tracking-[.14em] text-coral-dark">
          ACESSO SEGURO
        </span>
        <div>
          <h1>Crie uma nova senha</h1>
          <p className="mt-1 text-muted">
            Escolha uma senha com pelo menos oito caracteres.
          </p>
        </div>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Nova senha
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        </label>
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          Confirme a nova senha
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            name="confirmation"
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        </label>
        {message && (
          <p
            className={`rounded-lg p-3 text-sm ${complete ? "bg-[#e6f0e9] text-[#3e6559]" : "bg-[#f9e5df] text-[#7d3e32]"}`}
            role="status"
          >
            {message}
          </p>
        )}
        {complete ? (
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-coral px-5 py-2.5 font-bold text-white transition hover:bg-coral-dark"
            onClick={() => router.replace("/")}
          >
            Ir para o Chamaí <Check size={18} />
          </button>
        ) : (
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-coral px-5 py-2.5 font-bold text-white transition hover:bg-coral-dark disabled:cursor-not-allowed disabled:opacity-60"
            disabled={pending}
          >
            {pending ? "Salvando…" : "Salvar nova senha"}
            <ArrowRight size={18} />
          </button>
        )}
      </form>
    </main>
  );
}
