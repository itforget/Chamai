"use client";

import { useState, useTransition } from "react";
import { ArrowRight, BriefcaseBusiness, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { registerProfessional } from "@/modules/accounts/actions";
import type { Viewer } from "@/modules/marketplace/types";
import { Dialog } from "./dialog";
import { FacebookIcon, GoogleIcon } from "./auth-dialog";
import { StatusMessage } from "./status-message";
import { BirthDateInput } from "./birth-date-input";
import { CpfInput } from "./cpf-input";
import { PasswordInput } from "./password-input";

const fieldClass = "ui-field";

export function ProfessionalRegistrationDialog({
  viewer,
  onClose,
  onLogin,
  onSuccess,
}: {
  viewer: Viewer | null;
  onClose: () => void;
  onLogin: () => void;
  onSuccess: () => void;
}) {
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [pending, startTransition] = useTransition();
  const nameParts = viewer?.name.trim().split(/\s+/) || [];

  function continueWithSocial(provider: "google" | "facebook") {
    startTransition(async () => {
      setMessage("");
      setSuccess(false);
      const client = createClient();
      if (!client) {
        setMessage(
          `O acesso com ${provider === "google" ? "Google" : "Facebook"} está temporariamente indisponível.`,
        );
        return;
      }
      const next = encodeURIComponent("/?professional=1");
      const { error } = await client.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${next}`,
        },
      });
      if (error) {
        setMessage(
          `Não foi possível continuar com ${provider === "google" ? "Google" : "Facebook"}. Tente novamente.`,
        );
        setSuccess(false);
      }
    });
  }

  return (
    <Dialog
      title={
        viewer
          ? "Complete seu perfil profissional"
          : "Crie sua conta profissional"
      }
      onClose={onClose}
      wide
    >
      <form
        className="grid gap-5 p-5 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setMessage("");
          setSuccess(false);
          startTransition(async () => {
            try {
              const result = await registerProfessional({
                firstName: form.get("firstName"),
                lastName: form.get("lastName"),
                cpf: form.get("cpf"),
                birthDate: form.get("birthDate"),
                phone: form.get("phone"),
                professionalName: form.get("professionalName"),
                email: viewer ? undefined : form.get("email"),
                password: viewer ? undefined : form.get("password"),
              });
              setMessage(result.message);
              setSuccess(result.ok);
              if (result.ok && !result.confirmation) onSuccess();
            } catch {
              setMessage(
                "Não foi possível concluir o cadastro. Tente novamente.",
              );
            }
          });
        }}
      >
        <div className="flex items-start gap-3 rounded-xl bg-mint p-4 text-sm text-forest">
          <BriefcaseBusiness
            className="mt-0.5 shrink-0"
            size={20}
            aria-hidden="true"
          />
          <p>
            O primeiro mês para divulgar seus serviços é gratuito. Depois, o
            plano profissional custa R$ 80 por mês. Nenhuma cobrança é feita
            neste cadastro.
          </p>
        </div>

        {!viewer && (
          <>
            <button
              type="button"
              className="ui-button ui-button-secondary w-full"
              disabled={pending}
              onClick={() => continueWithSocial("google")}
            >
              <GoogleIcon />
              Continuar com Google
            </button>
            <button
              type="button"
              className="ui-button ui-button-secondary w-full"
              disabled={pending}
              onClick={() => continueWithSocial("facebook")}
            >
              <FacebookIcon />
              Continuar com Facebook
            </button>
            <div className="flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
              <span>ou cadastre com e-mail</span>
            </div>
            <fieldset className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-3 font-display text-lg font-extrabold text-forest">
                Seu acesso
              </legend>
              <label className="ui-label">
                E-mail
                <input
                  className={fieldClass}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="voce@exemplo.com"
                />
              </label>
              <label className="ui-label">
                Senha
                <PasswordInput
                  className={fieldClass}
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  placeholder="Pelo menos 8 caracteres"
                />
              </label>
            </fieldset>
          </>
        )}

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 font-display text-lg font-extrabold text-forest">
            Seus dados profissionais
          </legend>
          <label className="ui-label">
            Nome
            <input
              className={fieldClass}
              name="firstName"
              autoComplete="given-name"
              required
              minLength={2}
              maxLength={50}
              defaultValue={viewer?.firstName || nameParts[0] || ""}
            />
          </label>
          <label className="ui-label">
            Sobrenome
            <input
              className={fieldClass}
              name="lastName"
              autoComplete="family-name"
              required
              minLength={2}
              maxLength={80}
              defaultValue={viewer?.lastName || nameParts.slice(1).join(" ")}
            />
          </label>
          <label className="ui-label">
            CPF
            <CpfInput className={fieldClass} defaultValue={viewer?.cpf} />
          </label>
          <label className="ui-label">
            Data de nascimento
            <BirthDateInput
              className={fieldClass}
              defaultValue={viewer?.birthDate}
            />
          </label>
          <label className="ui-label">
            Celular com DDD
            <input
              className={fieldClass}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              minLength={10}
              maxLength={15}
              defaultValue={viewer?.phone}
              placeholder="(61) 99999-9999"
            />
          </label>
          <label className="ui-label">
            Nome exibido aos clientes
            <input
              className={fieldClass}
              name="professionalName"
              required
              minLength={3}
              maxLength={80}
              defaultValue={viewer?.name}
              placeholder="Ex.: Ana Silva"
            />
          </label>
        </fieldset>

        <p className="rounded-xl border border-line bg-cream p-4 text-sm leading-relaxed text-copy">
          Seus dados pessoais não aparecem para os clientes. Apenas o nome
          profissional, os serviços e a foto ficam no perfil público. Ao
          adicionar um serviço, você escolherá as Regiões Administrativas
          atendidas por ele.
        </p>

        {message && (
          <StatusMessage
            message={message}
            tone={success ? "success" : "error"}
          />
        )}
        <button className="ui-button ui-button-primary" disabled={pending}>
          {pending
            ? "Salvando perfil…"
            : viewer
              ? "Salvar perfil profissional"
              : "Criar perfil profissional"}
          {success ? <Check size={18} /> : <ArrowRight size={18} />}
        </button>
        {!viewer && (
          <button type="button" className="ui-text-button" onClick={onLogin}>
            Já tenho uma conta. Entrar
          </button>
        )}
      </form>
    </Dialog>
  );
}
