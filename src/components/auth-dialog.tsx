"use client";
import { useState, useTransition } from "react";
import { ArrowRight } from "lucide-react";
import { authenticate } from "@/modules/accounts/actions";
import { createClient } from "@/lib/supabase/client";
import { Dialog } from "./dialog";

function GoogleIcon() {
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
}: {
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [signup, setSignup] = useState(false);
  const [accountType, setAccountType] = useState<"customer" | "professional">(
    "customer",
  );
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function signInWithGoogle() {
    startTransition(async () => {
      setMessage("");
      if (signup && accountType === "professional") {
        setMessage(
          "Crie a conta profissional com e-mail e senha para definir o tipo de conta antes do primeiro acesso.",
        );
        return;
      }
      const client = createClient();
      if (!client) {
        setMessage("Conecte o projeto ao Supabase para entrar com Google.");
        return;
      }
      const { error } = await client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/`,
        },
      });
      if (error)
        setMessage(
          "Não foi possível iniciar o login com Google. Tente novamente.",
        );
    });
  }

  return (
    <Dialog
      title={
        signup
          ? "Seu próximo cuidado começa aqui."
          : "Que bom ter você por aqui."
      }
      onClose={onClose}
    >
      <form
        className="dialog-body stack"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          startTransition(async () => {
            try {
              const result = await authenticate({
                name: String(form.get("name") || ""),
                email: String(form.get("email")),
                password: String(form.get("password")),
                signup,
                accountType,
              });
              setMessage(result.message);
              if (result.ok && !result.confirmation) onSuccess();
            } catch {
              setMessage("Não foi possível conectar. Tente novamente.");
            }
          });
        }}
      >
        <p className="muted">
          Entre para agendar e acompanhar seus serviços em Brasília.
        </p>
        <button
          type="button"
          className="button oauth-button"
          disabled={pending}
          onClick={signInWithGoogle}
        >
          <GoogleIcon />
          {signup && accountType === "professional"
            ? "Google disponível para conta de cliente"
            : "Continuar com Google"}
        </button>
        <div className="auth-divider">
          <span>ou use seu e-mail</span>
        </div>
        {signup && (
          <>
            <label>
              Seu nome
              <input
                name="name"
                autoComplete="name"
                required
                minLength={3}
                maxLength={80}
                placeholder="Como podemos chamar você?"
              />
            </label>
            <fieldset className="account-type-options">
              <legend>Esta conta será usada como</legend>
              <label>
                <input
                  type="radio"
                  name="accountType"
                  checked={accountType === "customer"}
                  onChange={() => setAccountType("customer")}
                />
                Cliente — contratar serviços
              </label>
              <label>
                <input
                  type="radio"
                  name="accountType"
                  checked={accountType === "professional"}
                  onChange={() => setAccountType("professional")}
                />
                Profissional — divulgar e gerenciar serviços
              </label>
            </fieldset>
          </>
        )}
        <label>
          E-mail
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="voce@exemplo.com"
          />
        </label>
        <label>
          Senha
          <input
            name="password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={8}
            maxLength={128}
            required
            placeholder="Pelo menos 8 caracteres"
          />
        </label>
        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}
        <button className="button primary" disabled={pending}>
          {pending ? "Aguarde…" : signup ? "Criar minha conta" : "Entrar"}
          <ArrowRight size={18} />
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setSignup(!signup);
            setMessage("");
          }}
        >
          {signup
            ? "Já tenho conta. Entrar"
            : "Ainda não tenho conta. Cadastrar"}
        </button>
      </form>
    </Dialog>
  );
}
