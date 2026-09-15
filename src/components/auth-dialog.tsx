"use client";
import { useState, useTransition } from "react";
import { ArrowRight } from "lucide-react";
import { authenticate } from "@/modules/accounts/actions";
import { createClient } from "@/lib/supabase/client";
import { Dialog } from "./dialog";

export function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
      <path
        fill="#4285F4"
        d="M21.6 12.2c0-.7-.1-1.5-.2-2.2H12v4h5.4a4.7 4.7 0 0 1-2 3v2.6h3.3c1.9-1.8 3-4.4 3-7.4Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 5-.9 6.7-2.4L15.4 17c-.9.6-2.1 1-3.4 1-2.6 0-4.9-1.8-5.7-4.2H3v2.7A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.3 13.8A6 6 0 0 1 6 12c0-.6.1-1.2.3-1.8V7.5H3A10 10 0 0 0 2 12c0 1.6.4 3.1 1 4.5l3.3-2.7Z"
      />
      <path
        fill="#EA4335"
        d="M12 6c1.5 0 2.8.5 3.9 1.5l2.9-2.8A9.7 9.7 0 0 0 12 2a10 10 0 0 0-9 5.5l3.3 2.7C7.1 7.8 9.4 6 12 6Z"
      />
    </svg>
  );
}

export function AuthDialog({
  onClose,
  onSuccess,
  professionalIntent = false,
}: {
  onClose: () => void;
  onSuccess: () => void;
  professionalIntent?: boolean;
}) {
  const [signup, setSignup] = useState(false);
  const [recoveringPassword, setRecoveringPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsSuccess, setMessageIsSuccess] = useState(false);
  const [pending, startTransition] = useTransition();

  function signInWithGoogle() {
    startTransition(async () => {
      setMessage("");
      setMessageIsSuccess(false);
      const client = createClient();
      if (!client) {
        setMessage(
          "O acesso com Google está temporariamente indisponível. Tente novamente.",
        );
        return;
      }
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(professionalIntent ? "/?professional=1" : "/")}`,
        },
      });
      if (error)
        setMessage(
          "Não foi possível iniciar o login com Google. Tente novamente.",
        );
    });
  }

  function sendPasswordRecovery(email: string) {
    startTransition(async () => {
      setMessage("");
      setMessageIsSuccess(false);
      const client = createClient();
      if (!client) {
        setMessage("A recuperação de senha está temporariamente indisponível.");
        return;
      }
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/redefinir-senha`,
      });
      if (error) {
        setMessage(
          "Não foi possível enviar o link. Confira o e-mail e tente novamente.",
        );
        return;
      }
      setMessage(
        "Se existir uma conta com este e-mail, enviaremos um link para redefinir sua senha.",
      );
      setMessageIsSuccess(true);
    });
  }

  return (
    <Dialog
      title={
        recoveringPassword
          ? "Recupere sua senha"
          : signup
            ? "Seu próximo cuidado começa aqui."
            : "Que bom ter você por aqui."
      }
      onClose={onClose}
    >
      <form
        className="grid gap-4.5 p-5 md:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          if (recoveringPassword) {
            sendPasswordRecovery(String(form.get("email") || ""));
            return;
          }
          startTransition(async () => {
            try {
              const result = await authenticate({
                name: String(form.get("name") || ""),
                email: String(form.get("email")),
                password: String(form.get("password")),
                signup,
              });
              setMessage(result.message);
              setMessageIsSuccess(result.ok);
              if (result.ok && !result.confirmation) onSuccess();
            } catch {
              setMessage("Não foi possível conectar. Tente novamente.");
              setMessageIsSuccess(false);
            }
          });
        }}
      >
        <p className="text-muted">
          {recoveringPassword
            ? "Informe seu e-mail para receber o link de recuperação."
            : "Entre para agendar e acompanhar seus serviços em Brasília."}
        </p>
        {!recoveringPassword && (
          <>
            <button
              type="button"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 w-full border border-line bg-paper text-forest hover:bg-cream"
              disabled={pending}
              onClick={signInWithGoogle}
            >
              <GoogleIcon />
              Continuar com Google
            </button>
            <div className="flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
              <span>ou use seu e-mail</span>
            </div>
          </>
        )}
        {signup && !recoveringPassword && (
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Seu nome
            <input
              className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
              name="name"
              autoComplete="name"
              required
              minLength={3}
              maxLength={80}
              placeholder="Como podemos chamar você?"
            />
          </label>
        )}
        <label className="grid gap-1.5 text-sm font-bold text-forest">
          E-mail
          <input
            className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="voce@exemplo.com"
          />
        </label>
        {!recoveringPassword && (
          <label className="grid gap-1.5 text-sm font-bold text-forest">
            Senha
            <input
              className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 py-2.5 text-ink outline-none transition placeholder:text-muted focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15"
              name="password"
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={8}
              maxLength={128}
              required
              placeholder="Pelo menos 8 caracteres"
            />
          </label>
        )}
        {message && (
          <p
            className={`rounded-lg bg-[#f9e5df] p-3 text-sm text-[#7d3e32] ${messageIsSuccess ? "bg-[#e6f0e9] text-[#3e6559]" : ""}`}
            role="status"
          >
            {message}
          </p>
        )}
        <button
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 py-2.5 font-bold transition enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60 bg-coral text-white hover:bg-coral-dark"
          disabled={pending}
        >
          {pending
            ? "Aguarde…"
            : recoveringPassword
              ? "Enviar link"
              : signup
                ? "Criar minha conta"
                : "Entrar"}
          <ArrowRight size={18} />
        </button>
        {!signup && !recoveringPassword && (
          <button
            type="button"
            className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
            onClick={() => {
              setRecoveringPassword(true);
              setMessage("");
            }}
          >
            Esqueci minha senha
          </button>
        )}
        <button
          type="button"
          className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-bold text-forest transition hover:text-coral-dark"
          onClick={() => {
            if (recoveringPassword) setRecoveringPassword(false);
            else setSignup(!signup);
            setMessage("");
            setMessageIsSuccess(false);
          }}
        >
          {recoveringPassword
            ? "Voltar para entrar"
            : signup
              ? "Já tenho conta. Entrar"
              : "Ainda não tenho conta. Cadastrar"}
        </button>
      </form>
    </Dialog>
  );
}
