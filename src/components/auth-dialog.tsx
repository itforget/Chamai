"use client";
import { useState, useTransition } from "react";
import { ArrowRight } from "lucide-react";
import { authenticate } from "@/modules/accounts/actions";
import { createClient } from "@/lib/supabase/client";
import { Dialog } from "./dialog";
import { StatusMessage } from "./status-message";
import { PasswordInput } from "./password-input";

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

export function FacebookIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
      <circle cx="12" cy="12" r="11" fill="#1877F2" />
      <path
        fill="white"
        d="M13.4 20v-6.9h2.3l.4-2.7h-2.7V8.7c0-.8.2-1.3 1.3-1.3h1.5V5c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v1.7H8v2.7h2.3V20h3.1Z"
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

  function signInWithSocial(provider: "google" | "facebook") {
    startTransition(async () => {
      setMessage("");
      setMessageIsSuccess(false);
      const client = createClient();
      if (!client) {
        setMessage(
          `O acesso com ${provider === "google" ? "Google" : "Facebook"} está temporariamente indisponível. Tente novamente.`,
        );
        return;
      }
      const { error } = await client.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(professionalIntent ? "/?professional=1" : "/")}`,
        },
      });
      if (error)
        setMessage(
          `Não foi possível iniciar o login com ${provider === "google" ? "Google" : "Facebook"}. Tente novamente.`,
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
            ? "Crie sua conta"
            : "Entre na sua conta"
      }
      onClose={onClose}
    >
      <form
        className="grid gap-5 p-5 sm:p-6"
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
        <p className="text-base leading-relaxed text-copy">
          {recoveringPassword
            ? "Informe seu e-mail para receber o link de recuperação."
            : signup
              ? "Encontre profissionais em Brasília e acompanhe seus agendamentos em um só lugar."
              : "Acesse seus agendamentos, favoritos e perfil."}
        </p>
        {!recoveringPassword && (
          <>
            <button
              type="button"
              className="ui-button ui-button-secondary w-full"
              disabled={pending}
              onClick={() => signInWithSocial("google")}
            >
              <GoogleIcon />
              Continuar com Google
            </button>
            <button
              type="button"
              className="ui-button ui-button-secondary w-full"
              disabled={pending}
              onClick={() => signInWithSocial("facebook")}
            >
              <FacebookIcon />
              Continuar com Facebook
            </button>
            <div className="flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
              <span>ou use seu e-mail</span>
            </div>
          </>
        )}
        {signup && !recoveringPassword && (
          <label className="ui-label">
            Seu nome
            <input
              className="ui-field"
              name="name"
              autoComplete="name"
              required
              minLength={3}
              maxLength={80}
              placeholder="Como podemos chamar você?"
            />
          </label>
        )}
        <label className="ui-label">
          E-mail
          <input
            className="ui-field"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="voce@exemplo.com"
          />
        </label>
        {!recoveringPassword && (
          <label className="ui-label">
            Senha
            <PasswordInput
              className="ui-field"
              name="password"
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={8}
              maxLength={128}
              required
              placeholder="Pelo menos 8 caracteres"
            />
          </label>
        )}
        {message && (
          <StatusMessage
            message={message}
            tone={messageIsSuccess ? "success" : "error"}
          />
        )}
        <button className="ui-button ui-button-primary" disabled={pending}>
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
            className="ui-text-button"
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
          className="ui-text-button"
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
        {signup && !recoveringPassword && (
          <p className="border-t border-line pt-4 text-sm font-normal leading-relaxed text-copy">
            Conheça os{" "}
            <a
              className="font-bold text-forest underline underline-offset-4"
              href="/termos"
              target="_blank"
              rel="noreferrer"
            >
              Termos de Uso
            </a>{" "}
            e a{" "}
            <a
              className="font-bold text-forest underline underline-offset-4"
              href="/privacidade"
              target="_blank"
              rel="noreferrer"
            >
              Política de Privacidade
            </a>{" "}
            do Chamaí.
          </p>
        )}
      </form>
    </Dialog>
  );
}
